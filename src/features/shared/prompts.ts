/**
 * The app's own prompts, in place of the phone's alerts and action sheets. Any code calls `showAlert` (the same shape
 * as React Native's `Alert.alert`); a PromptHost draws the prompt in the app's look. Prompts queue: a second waits until
 * the first has closed.
 *
 * The root layout mounts a PromptHost; so does each screen that covers the app as its own iOS presentation (the reminder
 * sheet, the category editor), because iOS shows a modal only from the topmost one. The host mounted last draws.
 */

export type PromptButtonStyle = 'default' | 'cancel' | 'destructive';

export type PromptButton = {
  text: string;
  /** `cancel`: muted, and what Back or a tap on the dim does. `destructive`: red. */
  style?: PromptButtonStyle;
  /** Runs once the prompt has closed. */
  onPress?: () => void;
  /** Names the button's testID (`prompt-dialog-<id>` / `prompt-sheet-<id>`); its style, or its place, when left out. */
  id?: string;
};

export type Prompt = { id: number; title: string; message?: string; buttons: PromptButton[] };

export type PromptKind = 'dialog' | 'sheet';

let queue: Prompt[] = [];
let nextId = 1;
let hosts: number[] = [];
let nextHostId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a prompt: a title, an optional message and its buttons. A button's `onPress` runs after the prompt closes. */
export const showAlert = (title: string, message: string | undefined, buttons: PromptButton[]): void => {
  queue = [...queue, { id: nextId++, title, message, buttons }];
  emit();
};

/** The prompt on screen (the head of the queue), or null. */
export const currentPrompt = (): Prompt | null => queue[0] ?? null;

/** The prompt has closed: the next one, if any, shows. */
export const settlePrompt = (id: number): void => {
  if (!queue.some((p) => p.id === id)) return;
  queue = queue.filter((p) => p.id !== id);
  emit();
};

export const subscribePrompts = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** A new PromptHost's id. */
export const newPromptHostId = (): number => nextHostId++;

/** The PromptHost `id` has mounted: it draws the prompts until it unmounts (the returned function) or another mounts. */
export const registerPromptHost = (id: number): (() => void) => {
  hosts = [...hosts, id];
  emit();
  return () => {
    hosts = hosts.filter((h) => h !== id);
    emit();
  };
};

/** The host that draws the prompts (the one mounted last), or null. */
export const activePromptHost = (): number | null => hosts.at(-1) ?? null;

/**
 * Dialog or sheet: one or two buttons (a notice with OK, or a confirm: Cancel and Delete) make a centered dialog; three
 * or more are a choice between actions, which shows as an action sheet (its rows, then Cancel).
 */
export const promptKind = (prompt: Prompt): PromptKind => (prompt.buttons.length > 2 ? 'sheet' : 'dialog');

/** Tests: drop every queued prompt. */
export const resetPrompts = (): void => {
  queue = [];
  emit();
};
