import {
  activePromptHost,
  currentPrompt,
  newPromptHostId,
  promptKind,
  registerPromptHost,
  resetPrompts,
  settlePrompt,
  showAlert,
  subscribePrompts,
} from '../prompts';

describe('prompts', () => {
  afterEach(() => resetPrompts());

  it('queues prompts: the first shows, the next waits until it is settled', () => {
    const seen = jest.fn();
    const unsubscribe = subscribePrompts(seen);
    showAlert('Delete note?', '“Milk” will be deleted.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }]);
    showAlert('Done', undefined, [{ text: 'OK' }]);
    expect(seen).toHaveBeenCalledTimes(2);
    const first = currentPrompt();
    expect(first).toMatchObject({ title: 'Delete note?', message: '“Milk” will be deleted.' });
    expect(first?.buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete']);
    settlePrompt(first!.id);
    expect(currentPrompt()?.title).toBe('Done');
    settlePrompt(currentPrompt()!.id);
    expect(currentPrompt()).toBeNull();
    unsubscribe();
  });

  it('the same prompt object stays current until it changes (a stable snapshot)', () => {
    showAlert('A', undefined, [{ text: 'OK' }]);
    expect(currentPrompt()).toBe(currentPrompt());
  });

  it('one or two buttons make a dialog; three or more a choice sheet', () => {
    const b = (text: string) => ({ text });
    expect(promptKind({ id: 1, title: 'x', buttons: [b('OK')] })).toBe('dialog');
    expect(promptKind({ id: 1, title: 'x', buttons: [b('Cancel'), b('Delete')] })).toBe('dialog');
    expect(promptKind({ id: 1, title: 'x', buttons: [b('Cancel'), b('Delete'), b('Skip')] })).toBe('sheet');
  });

  it('the host mounted last draws the prompts (one inside a sheet that covers the app); the one under it again once it goes', () => {
    const [root, sheet] = [newPromptHostId(), newPromptHostId()];
    const unregisterRoot = registerPromptHost(root);
    expect(activePromptHost()).toBe(root);
    const unregisterSheet = registerPromptHost(sheet);
    expect(activePromptHost()).toBe(sheet);
    unregisterSheet();
    expect(activePromptHost()).toBe(root);
    unregisterRoot();
    expect(activePromptHost()).toBeNull();
  });
});
