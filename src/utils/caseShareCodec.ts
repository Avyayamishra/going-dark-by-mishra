import type { CaseAccusationConfig } from '../types/accusation';
import type { CaseDefinition, CaseDispatch } from '../types/case';
import type {
  BuilderDraft,
  CommunityCasePayload,
  CommunityCaseTier,
} from '../types/communityCase';
import type { CaseHintTopic } from '../types/hints';
import {
  generateCaseVerificationHashes,
  hashString,
} from './caseVerification';
import { generateTableSql, sanitizeSqlIdentifier } from './tableImporter';

export const URL_SAFE_CHAR_LIMIT = 12_000;
export const CASE_HASH_PREFIX = '#case=';
export const PLAY_HASH_PREFIX = '#/play/';

export interface EncodeCaseUrlResult {
  encoded: string;
  hash: string;
  url: string;
  byteLength: number;
  isUrlSafe: boolean;
}

export type DecodeCaseResult =
  | { ok: true; payload: CommunityCasePayload }
  | { ok: false; error: string };

const VALID_TIERS = new Set<CommunityCaseTier>([
  'rookie',
  'detective',
  'master',
]);

// Forbidden plaintext answer keys that must NEVER appear in an exported payload
const FORBIDDEN_PLAINTEXT_KEYS = [
  'correctSuspectId',
  'correctMotiveId',
  'correctMethodId',
  'evidenceAnchors',
  'plaintextAnswer',
] as const;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const cleaned = input.trim().replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9_-]+$/.test(cleaned)) {
    throw new Error('Malformed base64url sequence');
  }
  const padded =
    cleaned.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((cleaned.length + 3) % 4);

  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

async function readStreamBytes(
  stream: ReadableStream<Uint8Array>
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function gzipCompress(data: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    return data;
  }
  const cs = new CompressionStream('gzip');
  const writer = cs.writable.getWriter();
  const writePromise = (async () => {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    await writer.write(copy);
    await writer.close();
  })();
  const [compressed] = await Promise.all([
    readStreamBytes(cs.readable),
    writePromise,
  ]);
  return compressed;
}

function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

async function gzipDecompress(data: Uint8Array): Promise<Uint8Array> {
  if (!isGzipBytes(data)) {
    return data;
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Gzip decompression is not supported in this browser.');
  }
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  const writePromise = (async () => {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    await writer.write(copy);
    await writer.close();
  })();
  const [decompressed] = await Promise.all([
    readStreamBytes(ds.readable),
    writePromise,
  ]);
  return decompressed;
}

/**
 * Strips any accidental extra/plaintext fields so the serialized
 * CommunityCasePayload strictly obeys the zero-spoiler schema.
 */
export function sanitizeCommunityPayload(
  payload: CommunityCasePayload
): CommunityCasePayload {
  const sanitizedDispatches: CaseDispatch[] = payload.dispatches.map((d, idx) => ({
    id: d.id || `comm-dispatch-${idx + 1}`,
    sender: d.sender.trim(),
    ...(d.senderRole?.trim() ? { senderRole: d.senderRole.trim() } : {}),
    subject: d.subject.trim(),
    timestamp: d.timestamp.trim() || 'Day 1 · 08:00',
    ...(d.priority ? { priority: d.priority } : {}),
    ...(d.excerpt?.trim() ? { excerpt: d.excerpt.trim() } : {}),
    body: d.body.trim(),
    ...(d.attachmentLabel?.trim()
      ? { attachmentLabel: d.attachmentLabel.trim() }
      : {}),
  }));

  const acc = payload.accusation;
  const sanitizedAccusation: CaseAccusationConfig = {
    caseId: acc.caseId,
    caseCode: 'COMMUNITY',
    caseTitle: payload.title.trim(),
    salt: acc.salt,
    suspects: acc.suspects.map((s) => ({
      id: s.id,
      label: s.label.trim(),
      ...(s.subtitle?.trim() ? { subtitle: s.subtitle.trim() } : {}),
    })),
    motives: acc.motives.map((m) => ({
      id: m.id,
      label: m.label.trim(),
      ...(m.subtitle?.trim() ? { subtitle: m.subtitle.trim() } : {}),
    })),
    methods: acc.methods.map((m) => ({
      id: m.id,
      label: m.label.trim(),
      ...(m.subtitle?.trim() ? { subtitle: m.subtitle.trim() } : {}),
    })),
    minEvidenceCards: Math.max(1, Math.floor(acc.minEvidenceCards)),
    solutionHash: acc.solutionHash.trim().toLowerCase(),
    requiredEvidenceHashes: acc.requiredEvidenceHashes.map((h) =>
      h.trim().toLowerCase()
    ),
    requiredEvidenceMatches: Math.max(1, Math.floor(acc.requiredEvidenceMatches)),
    debrief: {
      headline: acc.debrief.headline.trim(),
      summary: acc.debrief.summary.trim(),
      keyFindings: acc.debrief.keyFindings
        .map((k) => k.trim())
        .filter(Boolean),
    },
  };

  const sanitized: CommunityCasePayload = {
    v: 1,
    id: payload.id,
    title: payload.title.trim(),
    author: payload.author.trim(),
    tier: VALID_TIERS.has(payload.tier) ? payload.tier : 'detective',
    summary: payload.summary.trim(),
    estimatedMinutes: Math.max(2, Math.min(60, Math.round(payload.estimatedMinutes || 10))),
    dispatches: sanitizedDispatches,
    sql: payload.sql.trim(),
    ...(payload.hints && payload.hints.length > 0 ? { hints: payload.hints } : {}),
    accusation: sanitizedAccusation,
  };

  return sanitized;
}

/**
 * Validates any unknown JSON object against the CommunityCasePayload v1 contract.
 */
export function validateCommunityCasePayload(raw: unknown): DecodeCaseResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Shared case file must be a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.v !== 1) {
    return {
      ok: false,
      error: `Unsupported community case format version (expected v1).`,
    };
  }

  for (const forbidden of FORBIDDEN_PLAINTEXT_KEYS) {
    if (forbidden in obj) {
      return {
        ok: false,
        error: 'Case file failed spoiler-safety validation.',
      };
    }
  }

  if (typeof obj.id !== 'string' || !/^comm-[a-z0-9_-]{4,40}$/i.test(obj.id.trim())) {
    return {
      ok: false,
      error: 'Shared case is missing a valid community ID.',
    };
  }

  if (typeof obj.title !== 'string' || obj.title.trim().length === 0) {
    return { ok: false, error: 'Shared case is missing a title.' };
  }

  if (typeof obj.summary !== 'string' || obj.summary.trim().length === 0) {
    return { ok: false, error: 'Shared case is missing a summary.' };
  }

  if (typeof obj.tier !== 'string' || !VALID_TIERS.has(obj.tier as CommunityCaseTier)) {
    return { ok: false, error: 'Shared case has an invalid difficulty tier.' };
  }

  if (typeof obj.sql !== 'string' || obj.sql.trim().length === 0) {
    return { ok: false, error: 'Shared case contains no SQL schema or data.' };
  }

  if (!Array.isArray(obj.dispatches) || obj.dispatches.length === 0) {
    return { ok: false, error: 'Shared case must include at least one briefing dispatch.' };
  }

  for (const dispatch of obj.dispatches) {
    if (!dispatch || typeof dispatch !== 'object') {
      return { ok: false, error: 'Shared case contains a malformed dispatch.' };
    }
    const d = dispatch as Record<string, unknown>;
    if (
      typeof d.sender !== 'string' ||
      !d.sender.trim() ||
      typeof d.subject !== 'string' ||
      !d.subject.trim() ||
      typeof d.body !== 'string' ||
      !d.body.trim()
    ) {
      return {
        ok: false,
        error: 'A briefing dispatch is missing sender, subject, or body.',
      };
    }
  }

  if (!obj.accusation || typeof obj.accusation !== 'object' || Array.isArray(obj.accusation)) {
    return { ok: false, error: 'Shared case is missing hashed accusation metadata.' };
  }

  const acc = obj.accusation as Record<string, unknown>;
  for (const forbidden of FORBIDDEN_PLAINTEXT_KEYS) {
    if (forbidden in acc) {
      return {
        ok: false,
        error: 'Accusation block failed spoiler-safety validation.',
      };
    }
  }

  if (typeof acc.salt !== 'string' || !acc.salt.trim()) {
    return { ok: false, error: 'Shared case accusation salt is missing.' };
  }

  if (
    typeof acc.solutionHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(acc.solutionHash.trim())
  ) {
    return {
      ok: false,
      error: 'Shared case is missing a valid SHA-256 solution hash.',
    };
  }

  if (
    !Array.isArray(acc.requiredEvidenceHashes) ||
    acc.requiredEvidenceHashes.length === 0 ||
    !acc.requiredEvidenceHashes.every(
      (h) => typeof h === 'string' && /^[a-f0-9]{64}$/i.test(h.trim())
    )
  ) {
    return {
      ok: false,
      error: 'Shared case is missing valid SHA-256 evidence anchor hashes.',
    };
  }

  const validateOptions = (list: unknown, name: string): string | null => {
    if (!Array.isArray(list) || list.length < 2) {
      return `Shared case must list at least 2 ${name}.`;
    }
    for (const item of list) {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof (item as Record<string, unknown>).id !== 'string' ||
        !(item as Record<string, unknown>).id ||
        typeof (item as Record<string, unknown>).label !== 'string' ||
        !String((item as Record<string, unknown>).label).trim()
      ) {
        return `Shared case contains an invalid ${name} entry.`;
      }
    }
    return null;
  };

  const optErr =
    validateOptions(acc.suspects, 'suspects') ??
    validateOptions(acc.motives, 'motives') ??
    validateOptions(acc.methods, 'methods');
  if (optErr) {
    return { ok: false, error: optErr };
  }

  if (!acc.debrief || typeof acc.debrief !== 'object') {
    return { ok: false, error: 'Shared case is missing debrief metadata.' };
  }

  const debrief = acc.debrief as Record<string, unknown>;
  if (typeof debrief.headline !== 'string' || typeof debrief.summary !== 'string') {
    return { ok: false, error: 'Shared case debrief is malformed.' };
  }

  const normalized = sanitizeCommunityPayload({
    v: 1,
    id: String(obj.id).trim(),
    title: String(obj.title),
    author: typeof obj.author === 'string' ? obj.author : '',
    tier: obj.tier as CommunityCaseTier,
    summary: String(obj.summary),
    estimatedMinutes:
      typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes)
        ? obj.estimatedMinutes
        : 10,
    dispatches: obj.dispatches as CaseDispatch[],
    sql: String(obj.sql),
    hints: Array.isArray(obj.hints) ? (obj.hints as CaseHintTopic[]) : undefined,
    accusation: {
      caseId: String(obj.id).trim(),
      caseCode: 'COMMUNITY',
      caseTitle: String(obj.title),
      salt: String(acc.salt),
      suspects: acc.suspects as CaseAccusationConfig['suspects'],
      motives: acc.motives as CaseAccusationConfig['motives'],
      methods: acc.methods as CaseAccusationConfig['methods'],
      minEvidenceCards:
        typeof acc.minEvidenceCards === 'number' && Number.isFinite(acc.minEvidenceCards)
          ? Math.max(1, Math.floor(acc.minEvidenceCards))
          : 1,
      solutionHash: String(acc.solutionHash),
      requiredEvidenceHashes: acc.requiredEvidenceHashes as string[],
      requiredEvidenceMatches:
        typeof acc.requiredEvidenceMatches === 'number' &&
        Number.isFinite(acc.requiredEvidenceMatches)
          ? Math.max(1, Math.floor(acc.requiredEvidenceMatches))
          : 1,
      debrief: {
        headline: debrief.headline || 'Case Closed',
        summary: debrief.summary || 'Your investigation resolved the case.',
        keyFindings: Array.isArray(debrief.keyFindings)
          ? debrief.keyFindings.filter((k): k is string => typeof k === 'string')
          : [],
      },
    },
  });

  return { ok: true, payload: normalized };
}

/**
 * Extracts the encoded payload string from a URL hash (`#case=<encoded>` or `#/play/<encoded>`).
 */
export function extractEncodedCaseFromHash(hash: string): string | null {
  const trimmed = hash.trim();
  if (trimmed.startsWith(CASE_HASH_PREFIX)) {
    return trimmed.slice(CASE_HASH_PREFIX.length).trim() || null;
  }
  if (trimmed.startsWith(PLAY_HASH_PREFIX)) {
    return trimmed.slice(PLAY_HASH_PREFIX.length).trim() || null;
  }
  return null;
}

/**
 * Compresses and URL-safe Base64 encodes a sanitized CommunityCasePayload into `#case=...`.
 */
export async function encodeCaseToUrlHash(
  payload: CommunityCasePayload,
  baseUrl?: string
): Promise<EncodeCaseUrlResult> {
  const cleanPayload = sanitizeCommunityPayload(payload);
  const json = JSON.stringify(cleanPayload);
  const utf8Bytes = new TextEncoder().encode(json);
  const compressed = await gzipCompress(utf8Bytes);
  const encoded = bytesToBase64Url(compressed);
  const hash = `${CASE_HASH_PREFIX}${encoded}`;

  const originBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '');
  const url = originBase ? `${originBase}${hash}` : hash;
  const byteLength = new TextEncoder().encode(url).byteLength;
  const isUrlSafe = url.length <= URL_SAFE_CHAR_LIMIT;

  return {
    encoded,
    hash,
    url,
    byteLength,
    isUrlSafe,
  };
}

/**
 * Decodes and validates a `#case=<encoded>` or `#/play/<encoded>` hash (or raw encoded string).
 */
export async function decodeCaseFromUrlHash(
  hashOrEncoded: string
): Promise<DecodeCaseResult> {
  const trimmed = hashOrEncoded.trim();
  const encoded = trimmed.startsWith('#')
    ? extractEncodedCaseFromHash(trimmed)
    : trimmed;

  if (!encoded) {
    return {
      ok: false,
      error: 'The shared case link is empty or incomplete.',
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(encoded);
  } catch {
    return {
      ok: false,
      error: 'This shared case link appears truncated or corrupted.',
    };
  }

  let decompressed: Uint8Array;
  try {
    decompressed = await gzipDecompress(bytes);
  } catch {
    return {
      ok: false,
      error: 'Could not decompress the shared case link. It may have been truncated.',
    };
  }

  let parsed: unknown;
  try {
    const jsonText = new TextDecoder().decode(decompressed);
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      error: 'Could not read the shared case payload. The link may be damaged.',
    };
  }

  return validateCommunityCasePayload(parsed);
}

/**
 * Parses and validates an imported `.goingdark.json` file string.
 */
export function parseCommunityCaseJsonFile(jsonText: string): DecodeCaseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON file. Select a valid .goingdark.json community case file.',
    };
  }
  return validateCommunityCasePayload(parsed);
}

/**
 * Extracts the first `CREATE TABLE <name>` table name from SQL to build a clean default query.
 */
function inferFirstTableFromSql(sql: string): string | null {
  const match = sql.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`\[]?([a-zA-Z_][a-zA-Z0-9_]*)["`\]]?/i);
  return match?.[1] ?? null;
}

/**
 * Converts a validated CommunityCasePayload into a full CaseDefinition compatible
 * with useCaseEngine, SchemaDrawer, ErDiagramModal, SqlTerminal, EvidenceBoard,
 * AccusationModal, and CaseDebriefModal.
 */
export function communityPayloadToCaseDefinition(
  payload: CommunityCasePayload
): CaseDefinition {
  const clean = sanitizeCommunityPayload(payload);
  const firstTable = inferFirstTableFromSql(clean.sql);
  const defaultQuery = firstTable
    ? `-- Community Case: ${clean.title}\nSELECT * FROM ${firstTable} LIMIT 25;`
    : `-- Community Case: ${clean.title}\nSELECT name FROM sqlite_master WHERE type = 'table';`;

  return {
    id: clean.id,
    code: 'COMMUNITY',
    title: clean.title,
    tier: clean.tier,
    summary: clean.summary,
    estimatedMinutes: clean.estimatedMinutes,
    isCommunity: true,
    author: clean.author || undefined,
    defaultQuery,
    initialDispatches: clean.dispatches,
    loadBaseSql: async () => clean.sql,
    stages: [],
    hints: clean.hints ?? [],
    accusation: {
      ...clean.accusation,
      caseId: clean.id,
      caseCode: 'COMMUNITY',
      caseTitle: clean.title,
    },
  };
}

export function isCommunityCaseId(caseId: string): boolean {
  return caseId.startsWith('comm-');
}

/**
 * Builds a deterministic short ID (`comm-<6 hex chars>`) from case title, author, and SQL.
 */
export async function buildDeterministicCommunityId(
  title: string,
  author: string,
  sql: string
): Promise<string> {
  const digest = await hashString(
    `going-dark-community::${title.trim().toLowerCase()}::${author.trim().toLowerCase()}::${sql.trim()}`
  );
  return `comm-${digest.slice(0, 8)}`;
}

/**
 * Compiles an author's BuilderDraft into a zero-spoiler, SHA-256-hashed CommunityCasePayload.
 */
export async function buildCommunityPayloadFromDraft(
  draft: BuilderDraft
): Promise<CommunityCasePayload> {
  const sql = generateTableSql(draft.tables);
  const deterministicId = await buildDeterministicCommunityId(
    draft.title || 'untitled',
    draft.author || 'anonymous',
    sql
  );

  const cleanAnchors = draft.evidenceAnchors
    .map((a) => a.trim())
    .filter(Boolean);

  const { solutionHash, requiredEvidenceHashes } =
    await generateCaseVerificationHashes({
      salt: draft.salt,
      suspectId: draft.correctSuspectId,
      motiveId: draft.correctMotiveId,
      methodId: draft.correctMethodId,
      evidenceAnchors: cleanAnchors,
    });

  const dispatches: CaseDispatch[] = [
    {
      id: `${deterministicId}-briefing-1`,
      sender: draft.openingDispatch.sender.trim() || 'Case Desk',
      ...(draft.openingDispatch.senderRole.trim()
        ? { senderRole: draft.openingDispatch.senderRole.trim() }
        : {}),
      subject: draft.openingDispatch.subject.trim() || draft.title.trim(),
      timestamp: draft.openingDispatch.timestamp.trim() || 'Day 1 · 08:00',
      priority: 'urgent',
      body: draft.openingDispatch.body.trim(),
    },
  ];

  if (
    draft.includeInformantTip &&
    draft.informantDispatch.body.trim().length > 0
  ) {
    dispatches.push({
      id: `${deterministicId}-tip-2`,
      sender: draft.informantDispatch.sender.trim() || 'Anonymous Tip',
      ...(draft.informantDispatch.senderRole.trim()
        ? { senderRole: draft.informantDispatch.senderRole.trim() }
        : {}),
      subject: draft.informantDispatch.subject.trim() || 'Informant Note',
      timestamp: draft.informantDispatch.timestamp.trim() || 'Day 1 · 09:15',
      priority: 'standard',
      body: draft.informantDispatch.body.trim(),
    });
  }

  const normalizedMatches = Math.min(
    Math.max(1, draft.requiredEvidenceMatches),
    Math.max(1, requiredEvidenceHashes.length)
  );
  const normalizedMinCards = Math.max(1, draft.minEvidenceCards);

  const keyFindings = draft.debriefKeyFindings
    .map((line) => line.trim())
    .filter(Boolean);

  return sanitizeCommunityPayload({
    v: 1,
    id: deterministicId,
    title: draft.title.trim(),
    author: draft.author.trim(),
    tier: draft.tier,
    summary: draft.summary.trim(),
    estimatedMinutes: draft.estimatedMinutes || 10,
    dispatches,
    sql,
    accusation: {
      caseId: deterministicId,
      caseCode: 'COMMUNITY',
      caseTitle: draft.title.trim(),
      salt: draft.salt,
      suspects: draft.suspects.filter((s) => s.label.trim().length > 0),
      motives: draft.motives.filter((m) => m.label.trim().length > 0),
      methods: draft.methods.filter((m) => m.label.trim().length > 0),
      minEvidenceCards: normalizedMinCards,
      solutionHash,
      requiredEvidenceHashes,
      requiredEvidenceMatches: normalizedMatches,
      debrief: {
        headline:
          draft.debriefHeadline.trim() || `Case Closed: ${draft.title.trim()}`,
        summary:
          draft.debriefSummary.trim() ||
          'Your SQL investigation corroborated the culprit, motive, and method from the case records.',
        keyFindings:
          keyFindings.length > 0
            ? keyFindings
            : ['All forensic evidence anchors matched the verified case trail.'],
      },
    },
  });
}

export function buildCaseFilenameSlug(title: string): string {
  const slug = sanitizeSqlIdentifier(title || 'community-case', 'table').replace(
    /_/g,
    '-'
  );
  return `${slug}.goingdark.json`;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
