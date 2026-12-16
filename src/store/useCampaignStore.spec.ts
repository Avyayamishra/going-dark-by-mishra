import { describe, expect, it } from 'vitest';
import {
  acknowledgeTableInCampaign,
  createInitialCampaignState,
  markCaseSolvedInCampaign,
  markDispatchReadInCampaign,
  parsePersistedCampaignState,
  resetCaseInCampaign,
  setActiveCaseInCampaign,
  unlockStageInCampaign,
} from './useCampaignStore';

describe('useCampaignStore reducers', () => {
  it('starts with Case 01 unlocked and Case 02 locked until Case 01 is solved', () => {
    const initial = createInitialCampaignState();
    expect(initial.activeCaseId).toBe('case-01-vanishing');
    expect(initial.unlockedCaseIds).toContain('case-01-vanishing');
    expect(initial.unlockedCaseIds).not.toContain('case-02-dead-drop');

    // Cannot switch to locked Case 02
    const blockedSwitch = setActiveCaseInCampaign(initial, 'case-02-dead-drop');
    expect(blockedSwitch.activeCaseId).toBe('case-01-vanishing');

    // Solving Case 01 automatically unlocks Case 02
    const { state: afterSolve, newlyUnlockedCaseIds } =
      markCaseSolvedInCampaign(initial, 'case-01-vanishing');
    expect(afterSolve.solvedCaseIds).toContain('case-01-vanishing');
    expect(newlyUnlockedCaseIds).toEqual(['case-02-dead-drop']);
    expect(afterSolve.unlockedCaseIds).toContain('case-02-dead-drop');

    // Now switching to Case 02 succeeds
    const switched = setActiveCaseInCampaign(afterSolve, 'case-02-dead-drop');
    expect(switched.activeCaseId).toBe('case-02-dead-drop');
  });

  it('tracks unlocked stages, unseen tables, and read dispatches per case', () => {
    let state = createInitialCampaignState();
    state = unlockStageInCampaign(
      state,
      'case-01-vanishing',
      'stage-01-encrypted-comms',
      ['encrypted_chat_logs']
    );
    expect(state.unlockedStageIds['case-01-vanishing']).toEqual([
      'stage-01-encrypted-comms',
    ]);
    expect(state.unseenTableNames['case-01-vanishing']).toEqual([
      'encrypted_chat_logs',
    ]);

    state = acknowledgeTableInCampaign(
      state,
      'case-01-vanishing',
      'encrypted_chat_logs'
    );
    expect(state.unseenTableNames['case-01-vanishing']).toBeUndefined();

    state = markDispatchReadInCampaign(state, 'case-01-vanishing', 'disp-001');
    expect(state.readDispatchIds['case-01-vanishing']).toEqual(['disp-001']);
  });

  it('resets only the targeted case without affecting other cases', () => {
    let state = createInitialCampaignState();
    state = unlockStageInCampaign(
      state,
      'case-01-vanishing',
      'stage-01-encrypted-comms',
      ['encrypted_chat_logs']
    );
    state = markDispatchReadInCampaign(state, 'case-01-vanishing', 'disp-001');
    state = markCaseSolvedInCampaign(state, 'case-01-vanishing').state;
    state = unlockStageInCampaign(
      state,
      'case-02-dead-drop',
      'stage-02-offshore-ledger',
      ['offshore_transfers']
    );
    state = markDispatchReadInCampaign(state, 'case-02-dead-drop', 'disp-201');

    // Reset Case 02 only
    const afterReset = resetCaseInCampaign(state, 'case-02-dead-drop');

    // Case 02 stages & dispatches cleared
    expect(afterReset.unlockedStageIds['case-02-dead-drop']).toBeUndefined();
    expect(afterReset.readDispatchIds['case-02-dead-drop']).toBeUndefined();
    expect(afterReset.unseenTableNames['case-02-dead-drop']).toBeUndefined();

    // Case 01 remains completely intact and solved
    expect(afterReset.solvedCaseIds).toContain('case-01-vanishing');
    expect(afterReset.unlockedStageIds['case-01-vanishing']).toEqual([
      'stage-01-encrypted-comms',
    ]);
    expect(afterReset.readDispatchIds['case-01-vanishing']).toEqual(['disp-001']);
  });

  it('safely recovers from corrupted persisted campaign JSON', () => {
    const recovered = parsePersistedCampaignState('{{corrupted');
    expect(recovered.activeCaseId).toBe('case-01-vanishing');
    expect(recovered.unlockedCaseIds).toContain('case-01-vanishing');
  });
});
