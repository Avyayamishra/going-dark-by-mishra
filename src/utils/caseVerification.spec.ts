import { describe, expect, it } from 'vitest';
import { DEMO_CASE_ACCUSATION_CONFIG } from '../data/demoCaseAccusation';
import type { EvidenceCard } from '../store/useEvidenceStore';
import type { AccusationDraft, CaseAccusationConfig } from '../types/accusation';
import {
  buildEvidenceHash,
  buildTriadHash,
  extractCardFingerprints,
  generateCaseVerificationHashes,
  hashString,
  normalizeToken,
  sha256FallbackHex,
  verifyAccusation,
} from './caseVerification';

function makeRowCard(
  id: string,
  row: Record<string, unknown>,
  title = 'Row Card'
): EvidenceCard {
  return {
    id,
    caseId: 'case-01',
    type: 'row',
    title,
    columns: Object.keys(row),
    row,
    position: { x: 0, y: 0 },
    pinnedAt: 1700000000000,
  };
}

function makeCellCard(
  id: string,
  cellColumn: string,
  cellValue: unknown,
  title = 'Cell Card'
): EvidenceCard {
  return {
    id,
    caseId: 'case-01',
    type: 'cell',
    title,
    cellColumn,
    cellValue,
    position: { x: 0, y: 0 },
    pinnedAt: 1700000000000,
  };
}

function makeNoteCard(id: string, note: string): EvidenceCard {
  return {
    id,
    caseId: 'case-01',
    type: 'note',
    title: 'Field Note',
    note,
    position: { x: 0, y: 0 },
    pinnedAt: 1700000000000,
  };
}

describe('caseVerification utilities', () => {
  it('normalizes tokens consistently across casing, whitespace, numbers, and nullish values', () => {
    expect(normalizeToken('  Meridian   Vault C \n ')).toBe('meridian vault c');
    expect(normalizeToken(402)).toBe('402');
    expect(normalizeToken(null)).toBe('');
    expect(normalizeToken(undefined)).toBe('');
  });

  it('computes RFC 6234 SHA-256 hex digests matching Web Crypto and fallback implementation', async () => {
    const emptyDigest = await hashString('');
    const abcDigest = await hashString('abc');

    expect(emptyDigest).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(abcDigest).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );

    // Pure-TS fallback must match Web Crypto bit-for-bit
    expect(sha256FallbackHex('')).toBe(emptyDigest);
    expect(sha256FallbackHex('abc')).toBe(abcDigest);
    expect(sha256FallbackHex('going-dark::salt::test-vector-12345')).toBe(
      await hashString('going-dark::salt::test-vector-12345')
    );
  });

  it('produces identical triad and evidence hashes regardless of spacing or letter casing', async () => {
    const h1 = await buildTriadHash('salt-x', 'Suspect-102', 'MOTIVE-A', 'Method-B');
    const h2 = await buildTriadHash('salt-x', '  suspect-102 ', 'motive-a', 'method-b');
    expect(h1).toBe(h2);

    const e1 = await buildEvidenceHash('salt-x', '  MRD-4409 ');
    const e2 = await buildEvidenceHash('salt-x', 'mrd-4409');
    expect(e1).toBe(e2);
  });

  it('extracts normalized col=val and raw val fingerprints from row and cell cards, while excluding note cards', () => {
    const rowCard = makeRowCard('c-row', {
      event_id: 402,
      full_name: ' Marcus   Vance ',
      zone_name: 'Meridian Vault C',
      exit_at: null,
    });
    const rowFps = extractCardFingerprints(rowCard);
    expect(rowFps).toContain('event_id=402');
    expect(rowFps).toContain('402');
    expect(rowFps).toContain('full_name=marcus vance');
    expect(rowFps).toContain('marcus vance');
    expect(rowFps).toContain('zone_name=meridian vault c');
    expect(rowFps).toContain('meridian vault c');
    // NULL columns must not produce empty fingerprints
    expect(rowFps.some((fp) => fp.startsWith('exit_at='))).toBe(false);

    const cellCard = makeCellCard('c-cell', 'badge_code', 'MRD-4409');
    const cellFps = extractCardFingerprints(cellCard);
    expect(cellFps).toEqual(
      expect.arrayContaining(['badge_code=mrd-4409', 'mrd-4409'])
    );
    expect(cellFps).toHaveLength(2);

    // Note cards must never yield forensic fingerprints even if they contain exact record text
    const noteCard = makeNoteCard(
      'c-note',
      '2026-11-14 23:38:47 MRD-4409 2026-11-14 23:37:52'
    );
    expect(extractCardFingerprints(noteCard)).toEqual([]);
  });

  it('handles incomplete drafts and all 4 non-spoiling verification feedback branches', async () => {
    const salt = 'unit-test-salt';
    const hashes = await generateCaseVerificationHashes({
      salt,
      suspectId: 's-culprit',
      motiveId: 'm-greed',
      methodId: 'meth-override',
      evidenceAnchors: ['anchor-alpha', 'anchor-beta'],
    });

    const testConfig: CaseAccusationConfig = {
      caseId: 'case-test',
      caseCode: 'CASE 99',
      caseTitle: 'TEST',
      salt,
      suspects: [
        { id: 's-culprit', label: 'Culprit' },
        { id: 's-decoy', label: 'Decoy' },
      ],
      motives: [{ id: 'm-greed', label: 'Greed' }],
      methods: [{ id: 'meth-override', label: 'Override' }],
      minEvidenceCards: 2,
      solutionHash: hashes.solutionHash,
      requiredEvidenceHashes: hashes.requiredEvidenceHashes,
      requiredEvidenceMatches: 2,
      debrief: { headline: 'Solved', summary: 'Summary', keyFindings: ['A'] },
    };

    const goodCardA = makeRowCard('good-a', { token: 'Anchor-Alpha' });
    const goodCardB = makeCellCard('good-b', 'token', 'anchor-beta');
    const decoyCard1 = makeRowCard('decoy-1', { token: 'irrelevant-1' });
    const decoyCard2 = makeRowCard('decoy-2', { token: 'irrelevant-2' });
    const noteCard = makeNoteCard('note-1', 'anchor-alpha anchor-beta');
    const allCards = [goodCardA, goodCardB, decoyCard1, decoyCard2, noteCard];

    // 0. Incomplete: missing fields or note-only cards or duplicate card IDs
    const incompleteDraft: AccusationDraft = {
      suspectId: 's-culprit',
      motiveId: 'm-greed',
      methodId: 'meth-override',
      evidenceCardIds: ['good-a', 'note-1'],
    };
    const incompleteRes = await verifyAccusation(
      testConfig,
      incompleteDraft,
      allCards
    );
    expect(incompleteRes.isSolved).toBe(false);
    expect(incompleteRes.feedbackTitle).toBe('Incomplete Accusation');

    const dupCardRes = await verifyAccusation(
      testConfig,
      {
        suspectId: 's-culprit',
        motiveId: 'm-greed',
        methodId: 'meth-override',
        evidenceCardIds: ['good-a', 'good-a'],
      },
      allCards
    );
    expect(dupCardRes.isSolved).toBe(false);
    expect(dupCardRes.feedbackTitle).toBe('Incomplete Accusation');

    // Branch 1: triadMatched && evidenceMatched -> Solved
    const solvedRes = await verifyAccusation(
      testConfig,
      {
        suspectId: 's-culprit',
        motiveId: 'm-greed',
        methodId: 'meth-override',
        evidenceCardIds: ['good-a', 'good-b'],
      },
      allCards
    );
    expect(solvedRes.isSolved).toBe(true);
    expect(solvedRes.triadMatched).toBe(true);
    expect(solvedRes.evidenceMatched).toBe(true);
    expect(solvedRes.matchedAnchorCount).toBe(2);

    // Branch 2: triadMatched && !evidenceMatched
    const weakEvidenceRes = await verifyAccusation(
      testConfig,
      {
        suspectId: 's-culprit',
        motiveId: 'm-greed',
        methodId: 'meth-override',
        evidenceCardIds: ['good-a', 'decoy-1'],
      },
      allCards
    );
    expect(weakEvidenceRes.isSolved).toBe(false);
    expect(weakEvidenceRes.triadMatched).toBe(true);
    expect(weakEvidenceRes.evidenceMatched).toBe(false);
    expect(weakEvidenceRes.matchedAnchorCount).toBe(1);
    expect(weakEvidenceRes.feedbackMessage).toBe(
      "Your theory aligns, but the attached records don't prove it yet. Pin and link the specific database rows or cells that corroborate your claim."
    );

    // Branch 3: !triadMatched && evidenceMatched
    const wrongTriadRes = await verifyAccusation(
      testConfig,
      {
        suspectId: 's-decoy',
        motiveId: 'm-greed',
        methodId: 'meth-override',
        evidenceCardIds: ['good-a', 'good-b'],
      },
      allCards
    );
    expect(wrongTriadRes.isSolved).toBe(false);
    expect(wrongTriadRes.triadMatched).toBe(false);
    expect(wrongTriadRes.evidenceMatched).toBe(true);
    expect(wrongTriadRes.feedbackMessage).toBe(
      "Your cited evidence is relevant, but one or more conclusions (Suspect, Motive, or Method) don't match the facts."
    );

    // Branch 4: !triadMatched && !evidenceMatched
    const bothWrongRes = await verifyAccusation(
      testConfig,
      {
        suspectId: 's-decoy',
        motiveId: 'm-greed',
        methodId: 'meth-override',
        evidenceCardIds: ['decoy-1', 'decoy-2'],
      },
      allCards
    );
    expect(bothWrongRes.isSolved).toBe(false);
    expect(bothWrongRes.triadMatched).toBe(false);
    expect(bothWrongRes.evidenceMatched).toBe(false);
    expect(bothWrongRes.feedbackMessage).toBe(
      "The case file doesn't hold up. Re-examine the records and verify both your theory and your supporting evidence."
    );
  });

  it('verifies the real Case 01 hashed config against upgraded Meridian Vaults records', async () => {
    // Ensure no plaintext answer keys exist on the config object
    const configKeys = Object.keys(DEMO_CASE_ACCUSATION_CONFIG);
    expect(configKeys).not.toContain('correctSuspectId');
    expect(configKeys).not.toContain('correctMotiveId');
    expect(configKeys).not.toContain('correctMethodId');

    const vaultOverride402 = makeRowCard('row-402', {
      id: 402,
      badge_id: 'MRD-4409',
      full_name: 'Marcus Vance',
      zone: 'Vault Sector 4',
      entry_time: '2026-11-14T18:38:47-05:00',
      exit_time: null,
      terminal_note: 'MANUAL OVERRIDE // RELAY-TOKEN: BRN-7741',
    });
    const burnerCall901 = makeRowCard('row-901', {
      id: 901,
      caller_id: 102,
      receiver_handle: 'BRN-7741',
      started_at: '2026-11-14T23:37:52Z',
      duration_sec: 31,
      tower_sector: 'SECTOR-4E',
    });
    const irrelevantRow403 = makeRowCard('row-403', {
      id: 403,
      full_name: 'Sora Takahashi',
      zone: 'Server Rm B',
      entry_time: '2026-11-14T23:42:16Z',
      exit_time: '2026-11-14T23:58:02Z',
    });
    const chatCell = makeCellCard('cell-chat', 'sent_at', '2026-11-14T23:41:08Z');

    const allCards = [
      vaultOverride402,
      burnerCall901,
      irrelevantRow403,
      chatCell,
    ];

    // Correct theory + 2 corroborating rows solves Case 01
    const solvedWithRows = await verifyAccusation(
      DEMO_CASE_ACCUSATION_CONFIG,
      {
        suspectId: 'pers-102',
        motiveId: 'motive-vault-exfil',
        methodId: 'method-override-burner',
        evidenceCardIds: ['row-402', 'row-901'],
      },
      allCards
    );
    expect(solvedWithRows.isSolved).toBe(true);
    expect(solvedWithRows.matchedAnchorCount).toBe(2);

    // Correct theory + 1 row + 1 cell also solves Case 01
    const solvedMixed = await verifyAccusation(
      DEMO_CASE_ACCUSATION_CONFIG,
      {
        suspectId: 'pers-102',
        motiveId: 'motive-vault-exfil',
        methodId: 'method-override-burner',
        evidenceCardIds: ['row-402', 'cell-chat'],
      },
      allCards
    );
    expect(solvedMixed.isSolved).toBe(true);

    // Correct theory + 1 smoking gun + 1 irrelevant row must NOT solve (only 1 distinct anchor)
    const singleSmokingGun = await verifyAccusation(
      DEMO_CASE_ACCUSATION_CONFIG,
      {
        suspectId: 'pers-102',
        motiveId: 'motive-vault-exfil',
        methodId: 'method-override-burner',
        evidenceCardIds: ['row-402', 'row-403'],
      },
      allCards
    );
    expect(singleSmokingGun.isSolved).toBe(false);
    expect(singleSmokingGun.triadMatched).toBe(true);
    expect(singleSmokingGun.evidenceMatched).toBe(false);
    expect(singleSmokingGun.matchedAnchorCount).toBe(1);
  });
});
