import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from 'expo-router';

import { useLiveQuery } from '@/data/use-live-query';
import * as checklist from '@/domain/checklist';
import { newId } from '@/domain/ids';
import { MAX_ITEMS } from '@/domain/notes-constants';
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

import { EMPTY_ITEMS, RETURN_CARRY_MS } from './constants';
import { askAboutRemoteDelete, confirmConvertToText, confirmDeleteNote, showTooLongForChecklist } from './note-actions';
import { closeNote, openNewReminderFromNote } from './notes-navigation';
import { useAutosave } from './use-autosave';
import { useRemoteNoteUpdates } from './use-remote-note-updates';

type Draft = { title: string; body: string; items: ChecklistItem[] };

/** The note being edited: a stored one, or a new one that is stored only when Save is pressed. */
export type NoteSource = { mode: 'existing'; id: string } | { mode: 'new'; categoryId: string | null };

const EMPTY_DRAFT: Draft = { title: '', body: '', items: [] };

const draftOf = (note: Note): Draft => ({ title: note.title, body: note.body, items: note.items });

export type NoteViewModel = {
  status: 'loading' | 'notFound' | 'ready';
  /** Not stored yet: nothing is written until Save; Cancel / Back with text ask first. */
  isNewNote: boolean;
  /** A new note with something in it, not saved yet: Save is enabled (and leaving asks first). */
  canSave: boolean;
  /**
   * Closes the screen at once; the note (kind, text, category) is stored once, when the screen is removed (`leave`),
   * so the list updates after the pop, as it does for an existing note. A failure then is reported only.
   */
  saveNew: () => void;
  /** Cancel on a new note: closes, unless Save has already closed it. */
  cancelNew: () => void;
  /** The user chose Discard: leaving stores nothing, whatever was pressed before. */
  discardNew: () => void;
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
  /** Backspace removed the first item of its group: the title should take focus. Cleared by `focusHandled`. */
  focusTitleRequested: boolean;
  focusHandled: () => void;
  /** An item got focus (a tap, or a requested focus). */
  itemFocused: (id: string) => void;
  /** Text ↔ checklist. A checklist with ticked items asks first (the ticks are lost). */
  switchKind: () => void;
  /** A switch is running: body and item edits are paused (the title stays editable). */
  converting: boolean;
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
  /** Saves typed text, then opens the Add sheet prefilled from this note. */
  makeReminder: () => Promise<void>;
  /** Saves typed text now (blur, background). */
  flush: () => Promise<void>;
  /** Leaving the editor: saves typed text, then drops the note if it is still empty; a saved new note is stored. */
  leave: () => Promise<void>;
};

const report = (op: string) => (e: unknown) => telemetry.captureException(e, { op });

export const useNoteViewModel = (source: NoteSource): NoteViewModel => {
  const { notes: service } = useServices();
  const t = useT();
  const isNewNote = source.mode === 'new';
  const id = source.mode === 'existing' ? source.id : '';

  // A new note reads only the categories: the note itself lives in this screen until Save.
  const load = useCallback(async () => {
    const [note, categories] = await Promise.all([
      isNewNote ? Promise.resolve(null) : service.getNote(id),
      service.listCategories(),
    ]);
    return { note, categories };
  }, [service, id, isNewNote]);
  const { data, error } = useLiveQuery(load);
  // Once shown, the note stays: leaving (deleteIfEmpty) or Delete removes it while the screen is still sliding
  // away, and the reload must not flash "not found" there.
  const [shown, setShown] = useState<Note | null>(null);
  const loadedNote = data?.note ?? null;
  if (loadedNote && loadedNote !== shown) setShown(loadedNote);
  const note = loadedNote ?? shown;

  // The fields keep their own text: the stored note seeds them once and later reloads never overwrite typing.
  const [draft, setDraft] = useState<Draft | null>(isNewNote ? EMPTY_DRAFT : null);
  const [isNew, setIsNew] = useState(isNewNote);
  // The kind changes only through switchKind, together with the draft it reloads.
  const [kind, setNoteKind] = useState<NoteKind>('text');
  if (draft === null && note) {
    setDraft(draftOf(note));
    setNoteKind(note.kind);
    setIsNew(isEmptyNote(note));
  }

  // Reports a failed save and passes it on, so autosave keeps the text pending and leave keeps the note.
  // A checklist writes its items, a text note its body; never both, so neither overwrites the other kind.
  // While a switch converts the stored note, only the title is written: the body / items would be the old kind's.
  const switching = useRef<'off' | 'saving' | 'converting'>('off');
  const [converting, setConverting] = useState(false);
  const save = useCallback(
    (value: Draft): Promise<void> => {
      // A new note is written only by Save: autosave, flush and leaving store nothing.
      if (isNewNote) return Promise.resolve();
      return service
        .save(
          id,
          switching.current === 'converting'
            ? { title: value.title }
            : kind === 'checklist'
              ? { title: value.title, items: value.items }
              : { title: value.title, body: value.body },
        )
        .catch((e: unknown) => {
          report('note.save')(e);
          throw e;
        });
    },
    [service, id, kind, isNewNote],
  );
  const { flush: flushOrThrow, markSaved, hasPending } = useAutosave(draft, save);
  /** Never rejects: a failure was reported and the text stays pending. */
  const flush = useCallback(() => flushOrThrow().catch(() => undefined), [flushOrThrow]);

  const setTitle = useCallback((title: string) => setDraft((d) => (d === null ? d : { ...d, title })), []);
  /** Body and item changes; ignored while a switch is running (its result replaces them). */
  const update = useCallback((change: (d: Draft) => Draft) => {
    if (switching.current !== 'off') return;
    setDraft((d) => (d === null ? d : change(d)));
  }, []);
  const setBody = useCallback((body: string) => update((d) => ({ ...d, body })), [update]);

  // The latest rendered items, for choosing where focus goes (changes themselves use the queued draft). Item
  // texts typed since that render, and items added since, are counted on top until the next render.
  const itemsRef = useRef<ChecklistItem[]>([]);
  const typedText = useRef(new Map<string, string>());
  const pendingAdds = useRef(0);
  useEffect(() => {
    itemsRef.current = draft?.items ?? [];
    typedText.current.clear();
    pendingAdds.current = 0;
  });
  const textOf = (item: ChecklistItem) => typedText.current.get(item.id) ?? item.text;
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const [focusTitleRequested, setFocusTitleRequested] = useState(false);
  const focusHandled = useCallback(() => {
    setFocusItemId(null);
    setFocusTitleRequested(false);
  }, []);

  // Return pressed again before focus has moved to the item it just added still comes from the same item: the
  // next item then goes after the one just added, so quick presses add items in order (Review Focus 4).
  const addChain = useRef<{ from: string; last: string } | null>(null);
  // A Return and the newline the same key press may also type (a hardware keyboard, Android) must add one item.
  // Each one marks the item it came from until the next tick, with the item it added; the other then adds none.
  const returnedBySubmit = useRef(new Map<string, string>());
  const returnedByNewline = useRef(new Map<string, string>());
  const tickTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const markForTick = (marks: Map<string, string>, itemId: string, created: string) => {
    marks.set(itemId, created);
    const timer = setTimeout(() => {
      tickTimers.current.delete(timer);
      if (marks.get(itemId) === created) marks.delete(itemId);
    }, 0);
    tickTimers.current.add(timer);
  };
  useEffect(() => {
    const timers = tickTimers.current;
    return () => {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);
  /** Adds an empty item after `afterId` (or at the end of the open items) and focuses it; its id, or null if full. */
  const addAfter = useCallback(
    (afterId: string | null): string | null => {
      if (switching.current !== 'off' || itemsRef.current.length + pendingAdds.current >= MAX_ITEMS) return null;
      pendingAdds.current += 1;
      const created = newId();
      const chain = addChain.current;
      const anchor = afterId !== null && chain?.from === afterId ? chain.last : afterId;
      addChain.current = afterId === null ? null : { from: afterId, last: created };
      update((d) => ({ ...d, items: checklist.addItemAfter(d.items, anchor, created) }));
      setFocusItemId(created);
      return created;
    },
    [update],
  );
  // Keys typed on an item right after its Return, before focus has reached the item the Return added, still arrive
  // on the old item: they belong to the new one. Until an item takes focus (at most RETURN_CARRY_MS), whatever is
  // typed after the old item's text as it was at the Return moves to the latest item that Return chain added.
  // The old field may or may not have been reset to `base` before each key: `shown` is the text it last reported.
  // A report that extends `shown` added only its new end (no reset); any other report was typed after a reset, so
  // everything after `base` is new. Each key reports once, so a report equal to `shown` can only follow a reset.
  const carry = useRef<{ source: string; base: string; target: string; shown: string; at: number } | null>(null);
  const startCarry = useCallback((source: string, target: string) => {
    const item = itemsRef.current.find((i) => i.id === source);
    const previous = carry.current;
    carry.current = {
      source,
      base: item ? (typedText.current.get(item.id) ?? item.text) : '',
      target,
      shown: previous?.source === source ? previous.shown : item ? (typedText.current.get(item.id) ?? item.text) : '',
      at: Date.now(),
    };
  }, []);
  const addItemAfter = useCallback(
    (afterId: string | null) => {
      if (afterId !== null && returnedByNewline.current.has(afterId)) {
        // This key press already added its item through the newline it typed.
        returnedByNewline.current.delete(afterId);
        return;
      }
      const created = addAfter(afterId);
      if (afterId !== null && created !== null) {
        markForTick(returnedBySubmit.current, afterId, created);
        startCarry(afterId, created);
      }
    },
    [addAfter, startCarry],
  );
  const itemFocused = useCallback((itemId: string) => {
    if (addChain.current && addChain.current.last !== itemId) addChain.current = null;
    carry.current = null;
  }, []);
  // Backspace removes an item only when it was already empty before that key. iOS reports the key before the
  // change it makes (the text is still there, so nothing happens); Android may report it right after the change
  // that emptied the item, in the same tick. An item emptied by a change is "just emptied" until the next tick,
  // and a Backspace then is that change's own key. Cut or dictation leave nothing behind once the tick passes.
  const justEmptied = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = justEmptied.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);
  const setItemText = useCallback(
    (itemId: string, text: string) => {
      const item = itemsRef.current.find((i) => i.id === itemId);
      const before = item ? textOf(item) : '';
      if (text === '' && before !== '') {
        const marks = justEmptied.current;
        const previous = marks.get(itemId);
        if (previous !== undefined) clearTimeout(previous);
        marks.set(itemId, setTimeout(() => marks.delete(itemId), 0));
      }
      typedText.current.set(itemId, text);
      update((d) => ({ ...d, items: checklist.editItem(d.items, itemId, text) }));
    },
    [update],
  );
  const editItem = useCallback(
    (itemId: string, text: string) => {
      if (switching.current !== 'off') return;
      const breakAt = text.search(/\r?\n/);
      const c = carry.current;
      if (breakAt < 0 && c !== null && c.source === itemId) {
        if (text === c.base) {
          c.shown = text;
          setItemText(itemId, text);
          return;
        }
        if (Date.now() - c.at <= RETURN_CARRY_MS && text.startsWith(c.base)) {
          const extendsShown = text.length > c.shown.length && text.startsWith(c.shown);
          const added = text.slice(extendsShown ? c.shown.length : c.base.length);
          c.shown = text;
          setItemText(itemId, c.base);
          const target = itemsRef.current.find((i) => i.id === c.target);
          setItemText(c.target, (typedText.current.get(c.target) ?? target?.text ?? '') + added);
          return;
        }
        carry.current = null;
      }
      if (breakAt < 0) {
        addChain.current = null;
        setItemText(itemId, text);
        return;
      }
      // A Return: like a submit, it keeps the chain, so quick Returns from one item add items in order.
      // An item is one line: a newline (hardware Return, paste) splits it like one Return at that point.
      setItemText(itemId, text.slice(0, breakAt));
      const rest = text
        .slice(breakAt)
        .replace(/^\r?\n/, '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' ');
      const bySubmit = returnedBySubmit.current.get(itemId);
      let created: string | null;
      if (bySubmit !== undefined) {
        // The same key press already added an item through its submit: the rest goes there.
        returnedBySubmit.current.delete(itemId);
        created = bySubmit;
      } else {
        created = addAfter(itemId);
        if (created !== null) markForTick(returnedByNewline.current, itemId, created);
      }
      if (created !== null && rest) setItemText(created, rest);
    },
    [addAfter, setItemText],
  );
  const deleteItem = useCallback(
    (itemId: string) => update((d) => ({ ...d, items: checklist.removeItem(d.items, itemId) })),
    [update],
  );
  const removeItemIfEmpty = useCallback(
    (itemId: string) => {
      if (switching.current !== 'off') return;
      const item = itemsRef.current.find((i) => i.id === itemId);
      if (!item || textOf(item) !== '' || justEmptied.current.has(itemId)) return;
      addChain.current = null;
      update((d) => ({ ...d, items: d.items.filter((i) => !(i.id === itemId && i.text === '')) }));
      // Focus goes to the item shown above it in its group (open or done); the first of a group hands it to the title.
      const group = itemsRef.current.filter((i) => i.done === item.done);
      const previous = group[group.findIndex((i) => i.id === itemId) - 1];
      if (previous) setFocusItemId(previous.id);
      else setFocusTitleRequested(true);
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
  // A new note keeps its category here until Save stores it.
  const [newCategoryId, setNewCategoryId] = useState(source.mode === 'new' ? source.categoryId : null);
  const categoryId = isNewNote ? newCategoryId : note?.categoryId;
  const category = categories.find((c) => c.id === categoryId) ?? null;

  const setCategory = useCallback(
    (next: string | null) => {
      if (isNewNote) setNewCategoryId(next);
      else service.save(id, { categoryId: next }).catch(report('note.category'));
    },
    [service, id, isNewNote],
  );

  const pinned = note?.pinned ?? false;
  const archived = note?.archived ?? false;

  const togglePin = useCallback(() => {
    if (isNewNote) return; // not offered until saved
    service.pin(id, !pinned).catch(report('note.pin'));
    if (!pinned) analytics.event('note_pinned');
  }, [service, id, pinned, isNewNote]);

  const toggleArchive = useCallback(async () => {
    if (isNewNote) return; // not offered until saved
    if (archived) {
      await service.archive(id, false).catch(report('note.archive'));
      return;
    }
    await flush();
    analytics.event('note_archived');
    await service.archive(id, true).catch(report('note.archive'));
    closeNote();
  }, [service, id, archived, flush, isNewNote]);

  const heading = (draft ? displayTitle(draft) : '') || t('notes.untitled');
  const deleteNote = useCallback(() => {
    if (isNewNote) return; // not offered until saved: Cancel discards
    confirmDeleteNote(heading, t, async () => {
      await flush();
      await service.remove(id).catch(report('note.remove'));
      closeNote();
    });
  }, [heading, t, flush, service, id, isNewNote]);

  // Saved first, so the Add sheet reads what is on screen. Once one sheet is on its way, more taps open
  // nothing until this screen is in focus again (the sheet closed). A failed save opens nothing: try again.
  const makingReminder = useRef(false);
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        makingReminder.current = false;
      }),
    [navigation],
  );
  const makeReminder = useCallback(async () => {
    if (isNewNote || makingReminder.current) return; // not offered until saved
    makingReminder.current = true;
    try {
      await flushOrThrow();
    } catch {
      makingReminder.current = false; // reported by save; the text stays pending
      return;
    }
    openNewReminderFromNote(id);
  }, [flushOrThrow, id, isNewNote]);

  // The latest draft, for Save, leaving and the in-memory convert: they keep their identity while typing, so the
  // header (which holds them) is not handed new options on every keystroke.
  const latestDraft = useRef(draft);
  useEffect(() => {
    latestDraft.current = draft;
  });
  const isEmpty = draft === null || isEmptyNote(draft);
  // Save pressed: the screen closes and the note is written when it is removed. Refs, so a second tap or a Cancel
  // in the same frame sees it before the next render.
  const [committed, setCommitted] = useState(false);
  const committedRef = useRef(false);
  const discardedRef = useRef(false);
  const writtenRef = useRef(false);
  const canSave = isNewNote && !committed && !isEmpty;
  const saveNew = useCallback(() => {
    if (!canSave || committedRef.current || discardedRef.current) return;
    committedRef.current = true;
    setCommitted(true);
    closeNote();
  }, [canSave]);
  const cancelNew = useCallback(() => {
    if (!committedRef.current) closeNote();
  }, []);
  const discardNew = useCallback(() => {
    discardedRef.current = true;
  }, []);
  // A category deleted while the editor was open shows as none, and is stored as none.
  const newNoteCategoryId = category?.id ?? null;

  const leave = useCallback(async () => {
    if (isNewNote) {
      // Stored only after Save, once, and never after Discard. The latest draft also has anything that reached the
      // fields after Save (a late keyboard commit).
      if (!committedRef.current || discardedRef.current || writtenRef.current) return;
      const latest = latestDraft.current;
      if (latest === null || isEmptyNote(latest)) return;
      writtenRef.current = true;
      try {
        await service.createWith({
          kind,
          title: latest.title,
          body: kind === 'text' ? latest.body : '',
          items: kind === 'checklist' ? latest.items : [],
          categoryId: newNoteCategoryId,
        });
      } catch (e: unknown) {
        report('note.createWith')(e);
        return;
      }
      analytics.event('note_created', { kind });
      return;
    }
    try {
      await flushOrThrow();
    } catch {
      // The typed text is not stored: the note may look empty in the database, so keep it.
      return;
    }
    await service.deleteIfEmpty(id).catch(report('note.deleteIfEmpty'));
  }, [flushOrThrow, service, id, isNewNote, kind, newNoteCategoryId]);

  // Another device changed this note (spec 2026-12-10-notes-sync §5.7). With nothing typed here waiting to be saved,
  // the fields take the stored version (not written back); otherwise the typing stays, and its save wins.
  const adoptRemoteEdit = useCallback(async () => {
    const idle = () => switching.current === 'off' && !hasPending();
    if (isNewNote || !idle()) return;
    const stored = await service.getNote(id).catch(() => null);
    if (!stored || !idle()) return;
    const loaded = draftOf(stored);
    markSaved(loaded);
    setDraft(loaded);
    setNoteKind(stored.kind);
    addChain.current = null;
  }, [isNewNote, hasPending, service, id, markSaved]);
  // Deleted on another device: nothing typed is lost without asking. Keep a copy stores the fields as a new note.
  const remoteDeleteAsked = useRef(false);
  const askRemoteDelete = useCallback(() => {
    if (remoteDeleteAsked.current) return;
    remoteDeleteAsked.current = true;
    const keepCopy = async () => {
      const latest = latestDraft.current;
      if (latest !== null && !isEmptyNote(latest)) {
        await service
          .createWith({
            kind,
            title: latest.title,
            body: kind === 'text' ? latest.body : '',
            items: kind === 'checklist' ? latest.items : [],
            categoryId: category?.id ?? null,
          })
          .catch(report('note.keepCopy'));
      }
      closeNote();
    };
    askAboutRemoteDelete(t, () => void keepCopy(), closeNote);
  }, [service, kind, category, t]);
  useRemoteNoteUpdates(isNewNote ? null : id, { onEdit: () => void adoptRemoteEdit(), onDelete: askRemoteDelete });

  /** A new note converts on screen, nothing is stored: the same conversion as NoteService.setKind. */
  const switchKindInMemory = useCallback(() => {
    const draft = latestDraft.current;
    if (draft === null) return;
    if (kind === 'text') {
      const items = checklist.textToItems(draft.body, newId);
      if (items === null) {
        showTooLongForChecklist(t);
        return;
      }
      setDraft({ ...draft, body: '', items });
      setNoteKind('checklist');
    } else {
      setDraft({ ...draft, body: checklist.itemsToText(draft.items), items: [] });
      setNoteKind('text');
    }
    addChain.current = null;
    carry.current = null;
  }, [kind, t]);

  const hasTicked = checklist.hasTickedItems(draft?.items ?? []);
  const switchKind = useCallback(() => {
    if (isNewNote) {
      if (kind === 'checklist' && hasTicked) confirmConvertToText(t, switchKindInMemory);
      else switchKindInMemory();
      return;
    }
    const convert = async () => {
      if (switching.current !== 'off') return;
      // Body and item edits stop now; the title stays editable throughout.
      switching.current = 'saving';
      setConverting(true);
      try {
        try {
          await flushOrThrow();
        } catch {
          // The latest typing is not stored: converting now would lose it.
          return;
        }
        switching.current = 'converting';
        const result = await service.setKind(id, kind === 'checklist' ? 'text' : 'checklist');
        if (result === 'tooLong') {
          // Nothing changed: the note stays as it is, with its fields; say why.
          showTooLongForChecklist(t);
          return;
        }
        const stored = await service.getNote(id);
        if (!stored) return;
        switching.current = 'off';
        // The converted note is what is stored: load it into the fields without writing it again, keeping a title
        // typed meanwhile (autosave then writes it with the new kind's fields).
        const loaded = draftOf(stored);
        markSaved(loaded);
        setDraft((d) => (d !== null && d.title !== stored.title ? { ...loaded, title: d.title } : loaded));
        setNoteKind(stored.kind);
        addChain.current = null;
      } catch (e: unknown) {
        report('note.setKind')(e);
      } finally {
        switching.current = 'off';
        setConverting(false);
      }
    };
    if (kind === 'checklist' && hasTicked) confirmConvertToText(t, () => void convert());
    else void convert();
  }, [flushOrThrow, service, id, kind, hasTicked, t, markSaved, isNewNote, switchKindInMemory]);

  const status = isNewNote || note ? 'ready' : data !== undefined || error !== null ? 'notFound' : 'loading';

  return {
    status,
    isNewNote,
    canSave,
    saveNew,
    cancelNew,
    discardNew,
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
    focusTitleRequested,
    itemFocused,
    converting,
    switchKind,
    categories,
    category,
    setCategory,
    pinned,
    archived,
    togglePin,
    toggleArchive,
    deleteNote,
    makeReminder,
    flush,
    leave,
  };
};
