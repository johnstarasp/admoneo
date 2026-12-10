import type { Occurrence, Reminder } from './types';
import { MAX_ITEM_TEXT, MAX_ITEMS, PREFILL_MAX_NOTE, PREFILL_MAX_TITLE } from './notes-constants';
import type { ChecklistItem, Note } from './notes';

const open = (items: ChecklistItem[]): ChecklistItem[] => items.filter((i) => !i.done);
const done = (items: ChecklistItem[]): ChecklistItem[] => items.filter((i) => i.done);

/** Ticking moves the item to the end of the done group; unticking to the end of the open group. */
export const toggleItem = (items: ChecklistItem[], id: string): ChecklistItem[] => {
  const target = items.find((i) => i.id === id);
  if (!target) return items;
  const rest = items.filter((i) => i.id !== id);
  const toggled = { ...target, done: !target.done };
  return toggled.done ? [...open(rest), ...done(rest), toggled] : [...open(rest), toggled, ...done(rest)];
};

/** What ticking `id` means: a tick, the tick of the last open item, an untick, or nothing (unknown id). */
export const tickOutcome = (items: ChecklistItem[], id: string): 'tick' | 'last' | 'untick' | null => {
  const target = items.find((i) => i.id === id);
  if (!target) return null;
  if (target.done) return 'untick';
  return open(items).length === 1 ? 'last' : 'tick';
};

/** A new empty open item right after `afterId`, or at the end of the open group when null. */
export const addItemAfter = (items: ChecklistItem[], afterId: string | null, newId: string): ChecklistItem[] => {
  if (items.length >= MAX_ITEMS) return items;
  const created: ChecklistItem = { id: newId, text: '', done: false };
  const index = afterId === null ? -1 : items.findIndex((i) => i.id === afterId && !i.done);
  if (index >= 0) return [...items.slice(0, index + 1), created, ...items.slice(index + 1)];
  const firstDone = items.findIndex((i) => i.done);
  const at = firstDone === -1 ? items.length : firstDone;
  return [...items.slice(0, at), created, ...items.slice(at)];
};

export const removeItem = (items: ChecklistItem[], id: string): ChecklistItem[] => items.filter((i) => i.id !== id);

export const editItem = (items: ChecklistItem[], id: string, text: string): ChecklistItem[] =>
  items.map((i) => (i.id === id ? { ...i, text: text.slice(0, MAX_ITEM_TEXT) } : i));

export const untickAll = (items: ChecklistItem[]): ChecklistItem[] => items.map((i) => (i.done ? { ...i, done: false } : i));

/** Reorders within the open group (indexes count open items only); done items keep their places. */
export const moveOpenItem = (items: ChecklistItem[], fromIndex: number, toIndex: number): ChecklistItem[] => {
  const openItems = open(items);
  if (fromIndex < 0 || fromIndex >= openItems.length || toIndex < 0 || toIndex >= openItems.length) return items;
  const reordered = [...openItems];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, moved);
  let next = 0;
  return items.map((i) => (i.done ? i : reordered[next++]));
};

const MARKER = /^(?:•|-|\*)\s+/;

const WHITESPACE = /\s/;

/** Where to cut a too-long text: after its last whitespace within the limit, else hard at the limit. */
const breakIndex = (text: string): number => {
  for (let i = MAX_ITEM_TEXT; i > 0; i--) if (WHITESPACE.test(text[i])) return i;
  // No space: keep an emoji or other surrogate pair whole.
  const lead = text.charCodeAt(MAX_ITEM_TEXT - 1);
  return lead >= 0xd800 && lead <= 0xdbff ? MAX_ITEM_TEXT - 1 : MAX_ITEM_TEXT;
};

/** A trimmed text as pieces of at most MAX_ITEM_TEXT characters; only the whitespace at a break is dropped. */
const pieces = (text: string): string[] => {
  const out: string[] = [];
  let rest = text;
  while (rest.length > MAX_ITEM_TEXT) {
    const at = breakIndex(rest);
    out.push(rest.slice(0, at).trimEnd());
    rest = rest.slice(at).trimStart();
  }
  if (rest) out.push(rest);
  return out;
};

/**
 * One open item per non-blank line, without a leading "• " / "- " / "* ". A line longer than an item
 * holds becomes several items, so no text is lost. Null when the text needs more than MAX_ITEMS items:
 * the caller refuses the conversion rather than drop text.
 */
export const textToItems = (body: string, newId: () => string): ChecklistItem[] | null => {
  const texts: string[] = [];
  for (const raw of body.split('\n')) {
    const text = raw.trim().replace(MARKER, '').trim();
    if (!text) continue;
    texts.push(...pieces(text));
    if (texts.length > MAX_ITEMS) return null;
  }
  return texts.map((text) => ({ id: newId(), text, done: false }));
};

export const itemsToText = (items: ChecklistItem[]): string => items.map((i) => i.text).join('\n');

export const hasTickedItems = (items: ChecklistItem[]): boolean => items.some((i) => i.done);

const openTexts = (items: ChecklistItem[]): string[] =>
  open(items)
    .map((i) => i.text.trim())
    .filter(Boolean);

export const reminderPrefillFrom = (note: Note): { title: string; note: string | null } => {
  const firstBodyLine = note.body
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean);
  const title = (note.title.trim() || firstBodyLine || openTexts(note.items)[0] || '').trim().slice(0, PREFILL_MAX_TITLE);
  const raw =
    note.kind === 'checklist'
      ? openTexts(note.items)
          .map((t) => `• ${t}`)
          .join('\n')
      : note.body.trim();
  const text = raw.slice(0, PREFILL_MAX_NOTE);
  return { title, note: text ? text : null };
};

export type NoteReminderState =
  | { kind: 'upcoming'; at: number }
  | { kind: 'done' | 'missed' | 'stopped' | 'none'; at: number | null };

export const noteReminderState = (reminder: Reminder, occurrences: Occurrence[]): NoteReminderState => {
  if (reminder.status === 'stopped') return { kind: 'stopped', at: null };
  if (reminder.status === 'active') {
    const pending = occurrences.filter((o) => o.status === 'pending').map((o) => o.fireAt);
    if (pending.length > 0) return { kind: 'upcoming', at: Math.min(...pending) };
  }
  let latest: { kind: 'done' | 'missed'; at: number } | null = null;
  for (const o of occurrences) {
    if (o.status !== 'done' && o.status !== 'missed') continue;
    const at = o.completedAt ?? o.fireAt;
    if (!latest || at > latest.at) latest = { kind: o.status, at };
  }
  return latest ?? { kind: 'none', at: null };
};
