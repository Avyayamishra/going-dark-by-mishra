import { describe, expect, it } from 'vitest';
import { CASE_01_VANISHING } from '../cases/case01';
import { CASE_02_DEAD_DROP } from '../cases/case02';
import { CASE_03_GHOST_PROTOCOL } from '../cases/case03';
import type { EvidenceCard } from '../store/useEvidenceStore';
import type { CaseStageUnlock } from '../types/case';
import {
  buildPassphraseHash,
  buildStageHash,
  evaluatePassphraseStage,
  evaluatePinnedEvidenceStages,
  evaluateQueryStages,
} from './stageEvaluator';

describe('stageEvaluator', () => {
  it('unlocks Case 01 encrypted_chat_logs via query_fingerprint when burner token BRN-7741 appears', async () => {
    const salt = CASE_01_VANISHING.accusation.salt;

    const miss = await evaluateQueryStages(
      CASE_01_VANISHING.stages,
      new Set(),
      salt,
      {
        columns: ['id', 'receiver_handle'],
        rows: [{ id: 880, receiver_handle: 'desk-archives' }],
      }
    );
    expect(miss).toHaveLength(0);

    const hit = await evaluateQueryStages(
      CASE_01_VANISHING.stages,
      new Set(),
      salt,
      {
        columns: ['id', 'receiver_handle'],
        rows: [{ id: 901, receiver_handle: '  BRN-7741  ' }],
      }
    );
    expect(hit).toHaveLength(1);
    expect(hit[0].id).toBe('stage-01-comms');

    // Already unlocked stage should not fire twice
    const repeat = await evaluateQueryStages(
      CASE_01_VANISHING.stages,
      new Set(['stage-01-comms']),
      salt,
      {
        columns: ['id', 'receiver_handle'],
        rows: [{ id: 901, receiver_handle: 'BRN-7741' }],
      }
    );
    expect(repeat).toHaveLength(0);
  });

  it('unlocks Case 02 offshore_transfers and Case 03 relay_intercepts on discovering their forensic fingerprints', async () => {
    const c2Hit = await evaluateQueryStages(
      CASE_02_DEAD_DROP.stages,
      new Set(),
      CASE_02_DEAD_DROP.accusation.salt,
      {
        columns: ['vendor_id', 'vendor_name'],
        rows: [{ vendor_id: 308, vendor_name: 'Northstarr Frieght' }],
      }
    );
    expect(c2Hit.map((s) => s.id)).toEqual(['stage-02-wire-ledger']);

    const c3Hit = await evaluateQueryStages(
      CASE_03_GHOST_PROTOCOL.stages,
      new Set(),
      CASE_03_GHOST_PROTOCOL.accusation.salt,
      {
        columns: ['id', 'device_serial'],
        rows: [{ id: 1042, device_serial: 'DEV-CLN-991' }],
      }
    );
    expect(c3Hit.map((s) => s.id)).toEqual(['stage-03-relay-dump']);
  });

  it('unlocks evidence_pinned stages only for data-backed row/cell cards and ignores note cards', async () => {
    const salt = 'test::salt::v1';
    const targetHash = await buildStageHash(salt, 'vault-override-402');

    const stages: CaseStageUnlock[] = [
      {
        id: 'stage-pin-test',
        title: 'Pin-Triggered Archive',
        trigger: {
          type: 'evidence_pinned',
          requiredHashes: [targetHash],
        },
        unlockSql: 'CREATE TABLE t (id INTEGER);',
        newTables: ['t'],
        unlockDispatch: {
          id: 'd-1',
          sender: 'Desk',
          subject: 'Unlocked',
          timestamp: '00:00 UTC',
          body: 'Unlocked',
        },
      },
    ];

    const noteCard: EvidenceCard = {
      id: 'note-1',
      caseId: 'case-x',
      type: 'note',
      title: 'vault-override-402',
      note: 'vault-override-402',
      position: { x: 0, y: 0 },
      pinnedAt: 1,
    };

    const noteOnlyRes = await evaluatePinnedEvidenceStages(
      stages,
      new Set(),
      salt,
      [noteCard]
    );
    expect(noteOnlyRes).toHaveLength(0);

    const cellCard: EvidenceCard = {
      id: 'cell-1',
      caseId: 'case-x',
      type: 'cell',
      title: 'Override Token',
      cellColumn: 'token',
      cellValue: 'VAULT-OVERRIDE-402',
      position: { x: 0, y: 0 },
      pinnedAt: 2,
    };

    const cellRes = await evaluatePinnedEvidenceStages(
      stages,
      new Set(),
      salt,
      [noteCard, cellCard]
    );
    expect(cellRes).toHaveLength(1);
    expect(cellRes[0].id).toBe('stage-pin-test');
  });

  it('validates passphrase unlocks case-insensitively with whitespace trimming', async () => {
    const salt = 'test::passphrase::v1';
    const expectedHash = await buildPassphraseHash(salt, 'KESTREL-9');

    const stages: CaseStageUnlock[] = [
      {
        id: 'stage-pass-test',
        title: 'Passphrase Archive',
        trigger: {
          type: 'passphrase',
          promptLabel: 'Enter code',
          placeholder: 'CODE',
          passphraseHash: expectedHash,
        },
        unlockSql: 'CREATE TABLE secret (id INTEGER);',
        newTables: ['secret'],
        unlockDispatch: {
          id: 'd-pass',
          sender: 'Desk',
          subject: 'Decrypted',
          timestamp: '00:00 UTC',
          body: 'Decrypted',
        },
      },
    ];

    const wrong = await evaluatePassphraseStage(
      stages,
      new Set(),
      salt,
      'stage-pass-test',
      'WRONG-TOKEN'
    );
    expect(wrong).toBeNull();

    const matched = await evaluatePassphraseStage(
      stages,
      new Set(),
      salt,
      'stage-pass-test',
      '  kestrel-9  '
    );
    expect(matched).not.toBeNull();
    expect(matched?.newTables).toContain('secret');
  });
});
