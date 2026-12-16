import type { EvidenceCard } from '../store/useEvidenceStore';
import type {
  AccusationDraft,
  CaseAccusationConfig,
  VerificationResult,
} from '../types/accusation';

/**
 * Normalizes any scalar value into a trimmed, lowercase, single-spaced string
 * so minor whitespace or casing variations never cause false negatives.
 */
export function normalizeToken(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Pure TypeScript SHA-256 (FIPS 180-4) fallback for environments where
 * `crypto.subtle` is unavailable (e.g., non-secure HTTP contexts).
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^
        ((e >>> 11) | (e << 21)) ^
        ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^
        ((a >>> 13) | (a << 19)) ^
        ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Returns the lowercase hex SHA-256 digest of a UTF-8 string using Web Crypto
 * when available, with a deterministic pure-TS SHA-256 fallback.
 */
export async function hashString(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof subtle.digest === 'function') {
    const encoded = new TextEncoder().encode(input);
    const buffer = await subtle.digest('SHA-256', encoded);
    const bytes = new Uint8Array(buffer);
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }
  return sha256FallbackHex(input);
}

/**
 * Builds the salted SHA-256 digest for a Suspect + Motive + Method triad.
 */
export async function buildTriadHash(
  salt: string,
  suspectId: string,
  motiveId: string,
  methodId: string
): Promise<string> {
  const s = normalizeToken(suspectId);
  const m = normalizeToken(motiveId);
  const meth = normalizeToken(methodId);
  return hashString(`${salt}::triad::${s}|${m}|${meth}`);
}

/**
 * Builds the salted SHA-256 digest for a single evidence anchor fingerprint.
 */
export async function buildEvidenceHash(
  salt: string,
  fingerprint: unknown
): Promise<string> {
  return hashString(`${salt}::evidence::${normalizeToken(fingerprint)}`);
}

/**
 * Extracts normalized candidate fingerprints from a data-backed EvidenceCard.
 * - `'row'` cards contribute both `col=val` and raw `val` for every non-null entry.
 * - `'cell'` cards contribute `cellColumn=cellValue` and raw `cellValue`.
 * - `'note'` cards are excluded from forensic verification.
 */
export function extractCardFingerprints(card: EvidenceCard): string[] {
  if (card.type === 'note') {
    return [];
  }

  const fingerprints = new Set<string>();

  if (card.type === 'row' && card.row && typeof card.row === 'object') {
    for (const [col, val] of Object.entries(card.row)) {
      if (val === null || val === undefined) continue;
      const normalizedCol = normalizeToken(col);
      const normalizedVal = normalizeToken(val);
      if (!normalizedVal) continue;
      if (normalizedCol) {
        fingerprints.add(`${normalizedCol}=${normalizedVal}`);
      }
      fingerprints.add(normalizedVal);
    }
  } else if (card.type === 'cell') {
    if (card.cellValue !== null && card.cellValue !== undefined) {
      const normalizedVal = normalizeToken(card.cellValue);
      const normalizedCol = normalizeToken(card.cellColumn);
      if (normalizedVal) {
        if (normalizedCol) {
          fingerprints.add(`${normalizedCol}=${normalizedVal}`);
        }
        fingerprints.add(normalizedVal);
      }
    }
  }

  return Array.from(fingerprints);
}

export interface GenerateCaseHashesInput {
  salt: string;
  suspectId: string;
  motiveId: string;
  methodId: string;
  evidenceAnchors: readonly string[];
}

export interface GeneratedCaseHashes {
  solutionHash: string;
  requiredEvidenceHashes: string[];
}

/**
 * Authoring & testing helper to produce salted SHA-256 solution and evidence
 * anchor digests for any case configuration.
 */
export async function generateCaseVerificationHashes(
  input: GenerateCaseHashesInput
): Promise<GeneratedCaseHashes> {
  const solutionHash = await buildTriadHash(
    input.salt,
    input.suspectId,
    input.motiveId,
    input.methodId
  );

  const requiredEvidenceHashes = await Promise.all(
    input.evidenceAnchors.map((anchor) => buildEvidenceHash(input.salt, anchor))
  );

  return {
    solutionHash,
    requiredEvidenceHashes,
  };
}

/**
 * Verifies a player's structured accusation draft against the case's salted
 * SHA-256 digests without revealing plaintext solution identifiers.
 */
export async function verifyAccusation(
  config: CaseAccusationConfig,
  draft: AccusationDraft,
  allCards: readonly EvidenceCard[]
): Promise<VerificationResult> {
  const suspectId = normalizeToken(draft.suspectId);
  const motiveId = normalizeToken(draft.motiveId);
  const methodId = normalizeToken(draft.methodId);

  const cardById = new Map(allCards.map((card) => [card.id, card]));
  const uniqueAttachedCards: EvidenceCard[] = [];
  const seenCardIds = new Set<string>();

  for (const cardId of draft.evidenceCardIds) {
    if (seenCardIds.has(cardId)) continue;
    const card = cardById.get(cardId);
    if (!card || card.type === 'note') continue;
    seenCardIds.add(cardId);
    uniqueAttachedCards.push(card);
  }

  // Completeness check
  if (
    !suspectId ||
    !motiveId ||
    !methodId ||
    uniqueAttachedCards.length < config.minEvidenceCards
  ) {
    return {
      isSolved: false,
      triadMatched: false,
      evidenceMatched: false,
      matchedAnchorCount: 0,
      requiredAnchorCount: config.requiredEvidenceMatches,
      feedbackTitle: 'Incomplete Accusation',
      feedbackMessage: `Select a Suspect, Motive, Method, and attach at least ${config.minEvidenceCards} data-backed Evidence Cards before submitting.`,
    };
  }

  // 1. Verify triad hash
  const submittedTriadHash = await buildTriadHash(
    config.salt,
    suspectId,
    motiveId,
    methodId
  );
  const triadMatched =
    submittedTriadHash === normalizeToken(config.solutionHash);

  // 2. Verify distinct evidence anchor hashes across attached data-backed cards
  const requiredSet = new Set(
    config.requiredEvidenceHashes.map((h) => normalizeToken(h))
  );
  const candidateFingerprints = new Set<string>();
  for (const card of uniqueAttachedCards) {
    for (const fp of extractCardFingerprints(card)) {
      candidateFingerprints.add(fp);
    }
  }

  const hashedCandidates = await Promise.all(
    Array.from(candidateFingerprints).map((fp) =>
      buildEvidenceHash(config.salt, fp)
    )
  );

  const matchedAnchors = new Set<string>();
  for (const digest of hashedCandidates) {
    if (requiredSet.has(digest)) {
      matchedAnchors.add(digest);
    }
  }

  const matchedAnchorCount = matchedAnchors.size;
  const evidenceMatched = matchedAnchorCount >= config.requiredEvidenceMatches;

  if (triadMatched && evidenceMatched) {
    return {
      isSolved: true,
      triadMatched: true,
      evidenceMatched: true,
      matchedAnchorCount,
      requiredAnchorCount: config.requiredEvidenceMatches,
      feedbackTitle: 'Case Verified',
      feedbackMessage:
        'Your theory and supporting database records align with the forensic trail. Case closed.',
    };
  }

  if (triadMatched && !evidenceMatched) {
    return {
      isSolved: false,
      triadMatched: true,
      evidenceMatched: false,
      matchedAnchorCount,
      requiredAnchorCount: config.requiredEvidenceMatches,
      feedbackTitle: 'Insufficient Corroboration',
      feedbackMessage:
        "Your theory aligns, but the attached records don't prove it yet. Pin and link the specific database rows or cells that corroborate your claim.",
    };
  }

  if (!triadMatched && evidenceMatched) {
    return {
      isSolved: false,
      triadMatched: false,
      evidenceMatched: true,
      matchedAnchorCount,
      requiredAnchorCount: config.requiredEvidenceMatches,
      feedbackTitle: 'Conclusions Do Not Match',
      feedbackMessage:
        "Your cited evidence is relevant, but one or more conclusions (Suspect, Motive, or Method) don't match the facts.",
    };
  }

  return {
    isSolved: false,
    triadMatched: false,
    evidenceMatched: false,
    matchedAnchorCount,
    requiredAnchorCount: config.requiredEvidenceMatches,
    feedbackTitle: 'Case File Rejected',
    feedbackMessage:
      "The case file doesn't hold up. Re-examine the records and verify both your theory and your supporting evidence.",
  };
}
