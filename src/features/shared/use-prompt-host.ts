import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import type { PromptDialogButtonSpec } from '@/components/prompt-dialog-button';
import type { SheetAction } from '@/components/sheet-action';

import {
  activePromptHost,
  currentPrompt,
  newPromptHostId,
  promptKind,
  registerPromptHost,
  settlePrompt,
  subscribePrompts,
  type PromptButton,
} from './prompts';

/** A sheet row's key: the button's id, or its place among the prompt's buttons. */
const rowKey = (button: PromptButton, index: number) => button.id ?? String(index);

/**
 * The prompt host's logic: shows the queue's first prompt (when it is the host mounted last). A button (or Back, or a tap on the dim, which act as its
 * cancel button) closes it; the button's action runs once the prompt has gone, and then the next prompt shows.
 */
export const usePromptHost = () => {
  /** This host's id once mounted; only the host mounted last shows prompts (see prompts.ts). */
  const [hostId] = useState(newPromptHostId);
  useEffect(() => registerPromptHost(hostId), [hostId]);
  const snapshot = useCallback(() => (activePromptHost() === hostId ? currentPrompt() : null), [hostId]);
  const prompt = useSyncExternalStore(subscribePrompts, snapshot, snapshot);
  /** The prompt that is closing: it stays drawn until it has gone. */
  const [closingId, setClosingId] = useState<number | null>(null);
  /** The closing prompt and the button that closed it (null: closed without one). */
  const chosen = useRef<{ id: number; button: PromptButton | null } | null>(null);
  const visible = prompt !== null && closingId !== prompt.id;

  const choose = useCallback(
    (button: PromptButton | null) => {
      if (!prompt || closingId === prompt.id) return;
      chosen.current = { id: prompt.id, button };
      setClosingId(prompt.id);
    },
    [prompt, closingId],
  );

  // Stable: the modal may call the handler it was given when it opened.
  const onDismiss = useCallback(() => {
    const pick = chosen.current;
    if (!pick) return;
    chosen.current = null;
    settlePrompt(pick.id);
    pick.button?.onPress?.();
  }, []);

  const cancelButton = prompt?.buttons.find((b) => b.style === 'cancel');
  const cancel = useMemo(() => (cancelButton ? () => choose(cancelButton) : undefined), [cancelButton, choose]);

  // A dialog: every button, in order; each names its testID by its id or its style.
  const dialogButtons = useMemo<PromptDialogButtonSpec[]>(
    () =>
      (prompt?.buttons ?? []).map((b) => ({
        testID: `prompt-dialog-${b.id ?? b.style ?? 'default'}`,
        label: b.text,
        tone: b.style ?? 'default',
        onPress: () => choose(b),
      })),
    [prompt, choose],
  );

  // A choice sheet: its rows are the buttons but Cancel, which is the sheet's own Cancel.
  const sheetActions = useMemo<SheetAction[]>(
    () =>
      (prompt?.buttons ?? [])
        .map((b, i) => ({ button: b, key: rowKey(b, i) }))
        .filter(({ button }) => button.style !== 'cancel')
        .map(({ button, key }) => ({ key, label: button.text, destructive: button.style === 'destructive' })),
    [prompt],
  );
  const selectSheet = useCallback(
    (key: string) => {
      const button = prompt?.buttons.find((b, i) => rowKey(b, i) === key);
      if (button) choose(button);
    },
    [prompt, choose],
  );
  /** The sheet's Cancel, the dim, Back or a drag down: its cancel button if it has one, else nothing. */
  const dismissSheet = useCallback(() => choose(cancelButton ?? null), [choose, cancelButton]);

  return {
    prompt,
    kind: prompt ? promptKind(prompt) : null,
    visible,
    choose,
    cancel,
    dialogButtons,
    cancelLabel: cancelButton?.text,
    sheetActions,
    selectSheet,
    dismissSheet,
    onDismiss,
  };
};
