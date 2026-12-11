import Storage from 'expo-sqlite/kv-store';

import { getCountdownState, resetCountdownStateCache, setCountdownState } from '../countdown-store';

const KEY = 'lockScreenCountdown.v1';

describe('countdown-store', () => {
  beforeEach(() => {
    Storage.clear();
    resetCountdownStateCache();
  });

  it('keeps the dismissed moments across launches', () => {
    setCountdownState({ dismissed: ['a@1@2', 'b@3@4'] });
    resetCountdownStateCache();
    expect(getCountdownState()).toEqual({ current: null, dismissed: ['a@1@2', 'b@3@4'] });
  });

  it('reads the single swiped-away moment stored by 0.3.0', () => {
    Storage.setItemSync(KEY, JSON.stringify({ current: null, dismissedKey: 'a@1@2' }));
    expect(getCountdownState().dismissed).toEqual(['a@1@2']);
  });

  it('ignores damaged data', () => {
    Storage.setItemSync(KEY, JSON.stringify({ current: { activityId: 1 }, dismissed: ['ok', 3, null] }));
    expect(getCountdownState()).toEqual({ current: null, dismissed: ['ok'] });
    resetCountdownStateCache();
    Storage.setItemSync(KEY, '{not json');
    expect(getCountdownState()).toEqual({ current: null, dismissed: [] });
  });
});
