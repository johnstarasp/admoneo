import { useCallback, useMemo, useState } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { displayTitle, type Note, type NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { telemetry } from '@/services/telemetry';

import { confirmDeleteNote } from './note-actions';
import { closeNote } from './notes-navigation';
import { useAutosave } from './use-autosave';

type Draft = { title: string; body: string };

export type NoteViewModel = {
  status: 'loading' | 'notFound' | 'ready';
  /** Blank title and body when the editor opened: the title takes focus. */
  isNew: boolean;
  title: string;
  body: string;
  setTitle: (title: string) => void;
  setBody: (body: string) => void;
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
    const [notes, categories] = await Promise.all([service.listNotes(), service.listCategories()]);
    return { note: notes.find((n) => n.id === id) ?? null, categories };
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
  if (draft === null && note) {
    setDraft({ title: note.title, body: note.body });
    setIsNew(note.title.trim() === '' && note.body.trim() === '');
  }

  // Reports a failed save and passes it on, so autosave keeps the text pending and leave keeps the note.
  const save = useCallback(
    (value: Draft) =>
      service.save(id, { title: value.title, body: value.body }).catch((e: unknown) => {
        report('note.save')(e);
        throw e;
      }),
    [service, id],
  );
  const { flush: flushOrThrow } = useAutosave(draft, save);
  /** Never rejects: a failure was reported and the text stays pending. */
  const flush = useCallback(() => flushOrThrow().catch(() => undefined), [flushOrThrow]);

  const setTitle = useCallback((title: string) => setDraft((d) => ({ title, body: d?.body ?? '' })), []);
  const setBody = useCallback((body: string) => setDraft((d) => ({ title: d?.title ?? '', body })), []);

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

  const heading = (draft ? displayTitle({ ...draft, items: [] }) : '') || t('notes.untitled');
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

  const status = note ? 'ready' : data !== undefined || error !== null ? 'notFound' : 'loading';

  return {
    status,
    isNew,
    title: draft?.title ?? '',
    body: draft?.body ?? '',
    setTitle,
    setBody,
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
