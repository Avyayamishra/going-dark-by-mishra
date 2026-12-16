import { describe, expect, it } from 'vitest';
import { createStarterTemplateDraft } from './builderDraft';
import {
  URL_SAFE_CHAR_LIMIT,
  buildCommunityPayloadFromDraft,
  communityPayloadToCaseDefinition,
  decodeCaseFromUrlHash,
  encodeCaseToUrlHash,
  parseCommunityCaseJsonFile,
} from './caseShareCodec';

describe('caseShareCodec', () => {
  it('round-trips a compiled community payload through gzip + URL-safe Base64 with zero plaintext spoilers', async () => {
    const draft = createStarterTemplateDraft();
    draft.evidenceAnchors = ['B-219', 'SMOKING-GUN-TOKEN-903'];
    const payload = await buildCommunityPayloadFromDraft(draft);

    // Ensure zero plaintext solution keys or raw smoking-gun anchors leak into serialized JSON
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('correctSuspectId');
    expect(serialized).not.toContain('correctMotiveId');
    expect(serialized).not.toContain('correctMethodId');
    expect(serialized).not.toContain('evidenceAnchors');
    expect(serialized).not.toContain('SMOKING-GUN-TOKEN-903');
    // Accusation block contains only SHA-256 digests
    expect(payload.accusation.solutionHash).toMatch(/^[a-f0-9]{64}$/);
    expect(payload.accusation.requiredEvidenceHashes.length).toBe(2);
    for (const h of payload.accusation.requiredEvidenceHashes) {
      expect(h).toMatch(/^[a-f0-9]{64}$/);
    }
    const { debrief: _debrief, ...verificationBlock } = payload.accusation;
    expect(JSON.stringify(verificationBlock)).not.toContain('SMOKING-GUN-TOKEN-903');
    expect(JSON.stringify(verificationBlock)).not.toContain('2026-11-05 02:14:48');

    const encoded = await encodeCaseToUrlHash(payload, 'https://goingdark.local/');
    expect(encoded.hash.startsWith('#case=')).toBe(true);
    expect(encoded.url.startsWith('https://goingdark.local/#case=')).toBe(true);
    expect(encoded.byteLength).toBeGreaterThan(0);
    expect(encoded.isUrlSafe).toBe(true);
    // URL-safe base64 has no +, /, or =
    expect(encoded.encoded).toMatch(/^[A-Za-z0-9_-]+$/);

    // Decode from #case= prefix
    const decoded = await decodeCaseFromUrlHash(encoded.hash);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.payload.id).toBe(payload.id);
    expect(decoded.payload.title).toBe(draft.title);
    expect(decoded.payload.author).toBe(draft.author);
    expect(decoded.payload.accusation.solutionHash).toBe(
      payload.accusation.solutionHash
    );
    expect(decoded.payload.sql).toBe(payload.sql);

    // Also supports #/play/<encoded> alias
    const decodedAlias = await decodeCaseFromUrlHash(`#/play/${encoded.encoded}`);
    expect(decodedAlias.ok).toBe(true);
  });

  it('rejects malformed, truncated, or spoiler-tainted hashes and JSON files', async () => {
    const empty = await decodeCaseFromUrlHash('#case=');
    expect(empty.ok).toBe(false);

    const garbage = await decodeCaseFromUrlHash('#case=%%%not_valid_base64%%%');
    expect(garbage.ok).toBe(false);

    const draft = createStarterTemplateDraft();
    const payload = await buildCommunityPayloadFromDraft(draft);
    const encoded = await encodeCaseToUrlHash(payload);

    // Truncated hash should fail cleanly without throwing
    const truncated = await decodeCaseFromUrlHash(
      `#case=${encoded.encoded.slice(0, Math.floor(encoded.encoded.length / 2))}`
    );
    expect(truncated.ok).toBe(false);

    // Reject a JSON file containing plaintext spoiler fields
    const tainted = parseCommunityCaseJsonFile(
      JSON.stringify({ ...payload, correctSuspectId: 'suspect-marcus' })
    );
    expect(tainted.ok).toBe(false);

    // Valid .goingdark.json round-trip
    const validFile = parseCommunityCaseJsonFile(JSON.stringify(payload));
    expect(validFile.ok).toBe(true);
  });

  it('flags isUrlSafe: false when encoded URL exceeds the safe character threshold', async () => {
    const draft = createStarterTemplateDraft();
    const payload = await buildCommunityPayloadFromDraft(draft);
    // Create pseudo-random incompressible SQL padding to exceed URL_SAFE_CHAR_LIMIT
    const randomChunks: string[] = [];
    let seed = 1337;
    for (let i = 0; i < 15000; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      randomChunks.push(String.fromCharCode(65 + (seed % 26)));
    }
    payload.sql = `${payload.sql}\n-- ${randomChunks.join('')}`;

    const encoded = await encodeCaseToUrlHash(payload, 'https://goingdark.local/');
    expect(encoded.url.length).toBeGreaterThan(URL_SAFE_CHAR_LIMIT);
    expect(encoded.isUrlSafe).toBe(false);
  });

  it('adapts a CommunityCasePayload into a standard CaseDefinition', async () => {
    const draft = createStarterTemplateDraft();
    const payload = await buildCommunityPayloadFromDraft(draft);
    const caseDef = communityPayloadToCaseDefinition(payload);

    expect(caseDef.code).toBe('COMMUNITY');
    expect(caseDef.isCommunity).toBe(true);
    expect(caseDef.author).toBe(draft.author);
    expect(caseDef.stages).toEqual([]);
    expect(caseDef.defaultQuery).toContain('SELECT * FROM');
    expect(await caseDef.loadBaseSql()).toBe(payload.sql);
  });
});
