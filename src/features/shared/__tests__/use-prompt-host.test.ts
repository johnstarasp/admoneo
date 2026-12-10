import { act, renderHook } from '@testing-library/react-native';

import { currentPrompt, resetPrompts, showAlert } from '../prompts';
import { usePromptHost } from '../use-prompt-host';

describe('usePromptHost', () => {
  afterEach(() => resetPrompts());

  it('shows the prompt; a button closes it and runs only once the prompt has gone', async () => {
    const onDelete = jest.fn();
    const { result } = await renderHook(() => usePromptHost());
    expect(result.current.prompt).toBeNull();
    await act(async () =>
      showAlert('Delete note?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onDelete }]),
    );
    expect(result.current).toMatchObject({ visible: true, kind: 'dialog' });
    await act(async () => result.current.choose(result.current.prompt!.buttons[1]));
    expect(result.current.visible).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();
    await act(async () => result.current.onDismiss());
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(result.current.prompt).toBeNull();
    // A late second dismiss runs nothing again.
    await act(async () => result.current.onDismiss());
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('a second prompt waits until the first has gone', async () => {
    const { result } = await renderHook(() => usePromptHost());
    await act(async () => {
      showAlert('First', undefined, [{ text: 'OK' }]);
      showAlert('Second', undefined, [{ text: 'OK' }]);
    });
    expect(result.current.prompt?.title).toBe('First');
    await act(async () => result.current.choose(result.current.prompt!.buttons[0]));
    expect(result.current.prompt?.title).toBe('First');
    await act(async () => result.current.onDismiss());
    expect(result.current).toMatchObject({ visible: true, prompt: { title: 'Second' } });
  });

  it('Back and a tap on the dim act as its cancel button; with none they do nothing', async () => {
    const onCancel = jest.fn();
    const { result } = await renderHook(() => usePromptHost());
    await act(async () => showAlert('Notice', undefined, [{ text: 'Got it' }]));
    expect(result.current.cancel).toBeUndefined();
    await act(async () => result.current.choose(result.current.prompt!.buttons[0]));
    await act(async () => result.current.onDismiss());
    await act(async () => showAlert('Sure?', undefined, [{ text: 'Keep', style: 'cancel', onPress: onCancel }, { text: 'Go' }]));
    await act(async () => result.current.cancel?.());
    await act(async () => result.current.onDismiss());
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(currentPrompt()).toBeNull();
  });

  it('three or more buttons are a choice sheet; closing it without a pick runs nothing', async () => {
    const onSkip = jest.fn();
    const { result } = await renderHook(() => usePromptHost());
    await act(async () =>
      showAlert('Repeating', undefined, [{ text: 'Skip', onPress: onSkip }, { text: 'Delete', style: 'destructive' }, { text: 'Cancel', style: 'cancel' }]),
    );
    expect(result.current.kind).toBe('sheet');
    await act(async () => result.current.dismissSheet());
    await act(async () => result.current.onDismiss());
    expect(onSkip).not.toHaveBeenCalled();
    expect(result.current.prompt).toBeNull();
  });

  it('only the host mounted last shows the prompt; once it unmounts the one under it does', async () => {
    const root = await renderHook(() => usePromptHost());
    const sheet = await renderHook(() => usePromptHost());
    await act(async () => showAlert('Discard changes?', undefined, [{ text: 'OK' }]));
    expect(sheet.result.current.prompt?.title).toBe('Discard changes?');
    expect(root.result.current.prompt).toBeNull();
    await sheet.unmount();
    expect(root.result.current.prompt?.title).toBe('Discard changes?');
  });
});
