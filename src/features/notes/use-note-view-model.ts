import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import * as checklist from '@/domain/checklist';
import { newId } from '@/domain/ids';
import {
  displayTitle,
  isEmptyNote,
  type ChecklistItem,
  type Note,
  type NoteCategory,
  type NoteKind,
} from '@/domain/notes';
import { useT } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { telemetry } from '@/services/telemetry';

import { EMPTY_ITEMS } from './constants';
import { confirmConvertToText, confirmDeleteNote } from './note-actions';
import { closeNote } from './notes-navigation';
import { useAutosave } from './use-autosave';

type Draft = { title: string; body: string; items: ChecklistItem[] };

const draftOf = (note: Note): Draft => ({ title: note.title, body: note.body, items: note.items });

export type NoteViewModel = {
  status: 'loading' | 'notFound' | 'ready';
  /** The note was empty (no title, text or filled item) when the editor opened: the title takes focus. */
  isNew: boolean;
  kind: NoteKind;
  title: string;
  body: string;
  /** A checklist's items: the open ones, then the done ones. */
  items: ChecklistItem[];
  setTitle: (title: string) => void;
  setBody: (body: string) => void;
  /** A new empty item after `afterId` (Return on it), or at the end of the open items (null); it takes focus. */
  addItemAfter: (afterId: string | null) => void;
  editItem: (id: string, text: string) => void;
  deleteItem: (id: string) => void;
  /** Backspace on an item: an empty one is removed and the item before it takes focus. */
  removeItemIfEmpty: (id: string) => void;
  toggleItem: (id: string) => void;
  /** Reorders the open items (indexes count open items only). */
  moveOpenItem: (fromIndex: number, toIndex: number) => void;
  untickAll: () => void;
  /** Return on the title of a checklist: focus the first open item, adding one when there is none. */
  focusFirstItem: () => void;
  /** The item that should take focus next, or null; `focusHandled` clears it once focused. */
  focusItemId: string | null;
  focusHandled: () => void;
  /** An item got focus (a tap, or a requested focus). */
  itemFocused: (id: string) => void;
  /** Text ↔ checklist. A checklist with ticked items asks first (the ticks are lost). */
  switchKind: () => void;
  /** Live categories in their display order. */
  categories: NoteCategory[];
  /** The note's category, or null for none (or one deleted meanwhile). */
  category: NoteCategory | null;
  setCategory: (id: string | null) => void;
  pinned: boolean;
  archived: boolean;
  togglePin: () => void;
  /** Archive closes the editor; Unarchive stays. */
  toggleArchive: () => Promise<void>;
  /** Asks first, then deletes and closes. */
  deleteNote: () => void;
  /** Saves typed text now (blur, background). */
  flush: () => Promise<void>;
  /** Leaving the editor: saves typed text, then drops the note if it is still empty. */
  leave: () => Promise<void>;
};

const report = (op: string) => (e: unknown) => telemetry.captureException(e, { op });

export const useNoteViewModel = (id: string): NoteViewModel => {
  const { notes: service } = useServices();
  const t = useT();

  const load = useCallback(async () => {
    const [note, categories] = await Promise.all([service.getNote(id), service.listCategories()]);
    return { note, categories };
  }, [service, id]);
  const { data, error } = useLiveQuery(load);
  // Once shown, the note stays: leaving (deleteIfEmpty) or Delete removes it while the screen is still sliding
  // away, and the reload must not flash "not found" there.
  const [shown, setShown] = useState<Note | null>(null);
  const loadedNote = data?.note ?? null;
  if (loadedNote && loadedNote !== shown) setShown(loadedNote);
  const note = loadedNote ?? shown;

  // The fields keep their own text: the stored note seeds them once and later reloads never overwrite typing.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  // The kind changes only through switchKind, together with the draft it reloads.
  const [kind, setNoteKind] = useState<NoteKind>('text');
  if (draft === null && note) {
    setDraft(draftOf(note));
    setNoteKind(note.kind);
    setIsNew(isEmptyNote(note));
  }

  // Reports a failed save and passes it on, so autosave keeps the text pending and leave keeps the note.
  // A checklist writes its items, a text note its body; never both, so neither overwrites the other kind.
  const save = useCallback(
    (value: Draft) =>
      service
        .save(id, kind === 'checklist' ? { title: value.title, items: value.items } : { title: value.title, body: value.body })
        .catch((e: unknown) => {
          report('note.save')(e);
          throw e;
        }),
    [service, id, kind],
  );
  const { flush: flushOrThrow, markSaved } = useAutosave(draft, save);
  /** Never rejects: a failure was reported and the text stays pending. */
  const flush = useCallback(() => flushOrThrow().catch(() => undefined), [flushOrThrow]);

  const update = useCallback(
    (change: (d: Draft) => Draft) => setDraft((d) => (d === null ? d : change(d))),
    [],
  );
  const setTitle = useCallback((title: string) => update((d) => ({ ...d, title })), [update]);
  const setBody = useCallback((body: string) => update((d) => ({ ...d, body })), [update]);

  // The latest rendered items, for choosing where focus goes (changes themselves use the queued draft).
  const itemsRef = useRef<ChecklistItem[]>([]);
  useEffect(() => {
    itemsRef.current = draft?.items ?? [];
  });
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const focusHandled = useCallback(() => setFocusItemId(null), []);

  // Return pressed again before focus has moved to the item it just added still comes from the same item: the
  // next item then goes after the one just added, so quick presses add items in order (Review Focus 4).
  const addChain = useRef<{ from: string; last: string } | null>(null);
  const addItemAfter = useCallback(
    (afterId: string | null) => {
      const created = newId();
      const chain = addChain.current;
      const anchor = afterId !== null && chain?.from === afterId ? chain.last : afterId;
      addChain.current = afterId === null ? null : { from: afterId, last: created };
      update((d) => ({ ...d, items: checklist.addItemAfter(d.items, anchor, created) }));
      setFocusItemId(created);
    },
    [update],
  );
  const itemFocused = useCallback((itemId: string) => {
    if (addChain.current && addChain.current.last !== itemId) addChain.current = null;
  }, []);
  const editItem = useCallback(
    (itemId: string, text: string) => {
      addChain.current = null;
      update((d) => ({ ...d, items: checklist.editItem(d.items, itemId, text) }));
    },
    [update],
  );
  const deleteItem = useCallback(
    (itemId: string) => update((d) => ({ ...d, items: checklist.removeItem(d.items, itemId) })),
    [update],
  );
  const removeItemIfEmpty = useCallback(
    (itemId: string) => {
      const items = itemsRef.current;
      const index = items.findIndex((i) => i.id === itemId);
      if (index < 0 || items[index].text !== '') return;
      addChain.current = null;
      update((d) => ({ ...d, items: d.items.filter((i) => !(i.id === itemId && i.text === '')) }));
      const previous = items[index - 1];
      if (previous) setFocusItemId(previous.id);
    },
    [update],
  );
  const toggleItem = useCallback(
    (itemId: string) => update((d) => ({ ...d, items: checklist.toggleItem(d.items, itemId) })),
    [update],
  );
  const moveOpenItem = useCallback(
    (fromIndex: number, toIndex: number) =>
      update((d) => ({ ...d, items: checklist.moveOpenItem(d.items, fromIndex, toIndex) })),
    [update],
  );
  const untickAll = useCallback(() => update((d) => ({ ...d, items: checklist.untickAll(d.items) })), [update]);
  const focusFirstItem = useCallback(() => {
    const first = itemsRef.current.find((i) => !i.done);
    if (first) setFocusItemId(first.id);
    else addItemAfter(null);
  }, [addItemAfter]);

  const categories = useMemo(
    () => (data?.categories ?? []).filter((c) => c.deletedAt === null).sort((a, b) => a.position - b.position),
    [data],
  );
  const category = categories.find((c) => c.id === note?.categoryId) ?? null;

  const setCategory = useCallback(
    (categoryId: string | null) => {
      service.save(id, { categoryId }).catch(report('note.category'));
    },
    [service, id],
  );

  const pinned = note?.pinned ?? false;
  const archived = note?.archived ?? false;

  const togglePin = useCallback(() => {
    service.pin(id, !pinned).catch(report('note.pin'));
    if (!pinned) analytics.event('note_pinned');
  }, [service, id, pinned]);

  const toggleArchive = useCallback(async () => {
    if (archived) {
      await service.archive(id, false).catch(report('note.archive'));
      return;
    }
    await flush();
    analytics.event('note_archived');
    await service.archive(id, true).catch(report('note.archive'));
    closeNote();
  }, [service, id, archived, flush]);

  const heading = (draft ? displayTitle(draft) : '') || t('notes.untitled');
  const deleteNote = useCallback(() => {
    confirmDeleteNote(heading, t, async () => {
      await flush();
      await service.remove(id).catch(report('note.remove'));
      closeNote();
    });
  }, [heading, t, flush, service, id]);

  const leave = useCallback(async () => {
    try {
      await flushOrThrow();
    } catch {
      // The typed text is not stored: the note may look empty in the database, so keep it.
      return;
    }
    await service.deleteIfEmpty(id).catch(report('note.deleteIfEmpty'));
  }, [flushOrThrow, service, id]);

  const hasTicked = checklist.hasTickedItems(draft?.items ?? []);
  const switchKind = useCallback(() => {
    const convert = async () => {
      try {
        await flushOrThrow();
      } catch {
        // The latest typing is not stored: converting now would lose it.
        return;
      }
      try {
        await service.setKind(id, kind === 'checklist' ? 'text' : 'checklist');
        const stored = await service.getNote(id);
        if (!stored) return;
        // The converted note is what is stored: load it into the fields without writing it again.
        const next = draftOf(stored);
        markSaved(next);
        setDraft(next);
        setNoteKind(stored.kind);
        addChain.current = null;
      } catch (e: unknown) {
        report('note.setKind')(e);
      }
    };
    if (kind === 'checklist' && hasTicked) confirmConvertToText(t, () => void convert());
    else void convert();
  }, [flushOrThrow, service, id, kind, hasTicked, t, markSaved]);

  const status = note ? 'ready' : data !== undefined || error !== null ? 'notFound' : 'loading';

  return {
    status,
    isNew,
    kind,
    title: draft?.title ?? '',
    body: draft?.body ?? '',
    items: draft?.items ?? EMPTY_ITEMS,
    setTitle,
    setBody,
    addItemAfter,
    editItem,
    deleteItem,
    removeItemIfEmpty,
    toggleItem,
    moveOpenItem,
    untickAll,
    focusFirstItem,
    focusItemId,
    focusHandled,
    itemFocused,
    switchKind,
    categories,
    category,
    setCategory,
    pinned,
    archived,
    togglePin,
    toggleArchive,
    deleteNote,
    flush,
    leave,
  };
};
