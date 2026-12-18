import type { TFunction } from 'i18next';

import { notifyChanged } from '@/data/changes';
import { createSerialQueue, type SerialQueue } from '@/data/db/serial-queue';
import type { Db } from '@/data/db/types';
import type { NoteCategoryRepository } from '@/data/note-category-repository';
import type { NoteRepository } from '@/data/note-repository';
import { publishRemoteNoteChanges } from '@/data/remote-note-changes';
import { SyncRepository } from '@/data/sync-repository';
import { itemsToText, textToItems } from '@/domain/checklist';
import { newId } from '@/domain/ids';
import {
  categoryDisplayName,
  isEmptyNote,
  needsRenumber,
  normalizeForSearch,
  positionBetween,
  type CategoryColor,
  type CategoryIcon,
  type Note,
  type NoteCategory,
  type NoteKind,
} from '@/domain/notes';

import { telemetry } from './telemetry';

export type NoteServiceDeps = {
  db: Db;
  notes: NoteRepository;
  categories: NoteCategoryRepository;
  /** Clears the link on the note's reminders (ReminderService.unlinkNote). */
  unlinkNote: (noteId: string) => Promise<void>;
  clock: () => number;
  /** The connection's write queue, shared with ReminderService (one is made when left out, for tests). */
  queue?: SerialQueue;
};

/** Remote notes are applied this many per transaction, so a save waits behind one chunk at most. */
export const REMOTE_APPLY_CHUNK = 100;

export type NoteSection = 'pinned' | 'rest';
/** `tooLong`: the text needs more checklist items than a checklist holds, so nothing was changed. */
export type SetKindResult = 'ok' | 'tooLong';
/** What Save stores for a new note. */
export type NewNote = Pick<Note, 'kind' | 'title' | 'body' | 'items' | 'categoryId'>;
export type NotePatch = Partial<Pick<Note, 'title' | 'body' | 'items' | 'categoryId'>>;
export type CategoryDraft = { name: string; color: CategoryColor; icon: CategoryIcon };
export type CategoryPatch = Partial<Pick<NoteCategory, 'name' | 'color' | 'icon'>>;

/**
 * The only place notes and note categories change. Writes run one at a time on the connection's shared queue, each
 * in one transaction, and notify once. Each change moves only its own sync clock (spec 2026-12-10-notes-sync §5.2):
 * content changes `updatedAt`, My order `positionUpdatedAt`, the pin `pinUpdatedAt`.
 */
export class NoteService {
  private readonly queue: SerialQueue;
  private readonly sync: SyncRepository;

  constructor(private readonly deps: NoteServiceDeps) {
    this.queue = deps.queue ?? createSerialQueue();
    this.sync = new SyncRepository(deps.db);
  }

  /** Stores a new note, written in full and once, at the top of My order (a new note is saved only by Save). */
  createWith(input: NewNote): Promise<Note> {
    return this.write(async () => {
      const now = this.deps.clock();
      const all = await this.deps.notes.listAll();
      const first = all.length === 0 ? null : Math.min(...all.map((n) => n.position));
      const note: Note = {
        id: newId(),
        kind: input.kind,
        title: input.title,
        body: input.body,
        items: input.items,
        categoryId: input.categoryId,
        pinned: false,
        archived: false,
        position: positionBetween(null, first),
        pinnedPosition: null,
        createdAt: now,
        updatedAt: now,
        positionUpdatedAt: now,
        pinUpdatedAt: now,
        deletedAt: null,
        searchText: '',
      };
      await this.deps.notes.upsert(note);
      return note;
    });
  }

  save(id: string, patch: NotePatch): Promise<void> {
    return this.update(id, () => patch);
  }

  deleteIfEmpty(id: string): Promise<boolean> {
    return this.write(async () => {
      const note = await this.deps.notes.get(id);
      if (!note) return false;
      if (!isEmptyNote(note)) return false;
      await this.deps.notes.tombstone(id, this.deps.clock());
      return true;
    });
  }

  pin(id: string, pinned: boolean): Promise<void> {
    return this.write(async () => {
      const note = await this.deps.notes.get(id);
      if (!note) return;
      let pinnedPosition: number | null = null;
      if (pinned) {
        const others = (await this.deps.notes.listAll()).filter((n) => n.pinned && n.id !== id);
        pinnedPosition = Math.max(0, ...others.map((n) => n.pinnedPosition ?? 0)) + 1;
      }
      await this.deps.notes.upsert({ ...note, pinned, pinnedPosition, pinUpdatedAt: this.deps.clock() });
    });
  }

  /** Archiving also unpins (a pin change); unarchiving changes only the content. */
  archive(id: string, archived: boolean): Promise<void> {
    return this.update(id, (_note, now) =>
      archived ? { archived, pinned: false, pinnedPosition: null, pinUpdatedAt: now } : { archived },
    );
  }

  /**
   * Text ↔ checklist: lines become items (a long line several) and items become lines, so no text is
   * lost. Text that needs more items than a checklist holds is refused (`tooLong`) and left as it is.
   * Same kind or missing note: no-op.
   */
  setKind(id: string, kind: NoteKind): Promise<SetKindResult> {
    return this.write(async (): Promise<SetKindResult> => {
      const note = await this.deps.notes.get(id);
      if (!note || note.kind === kind) return 'ok';
      let converted: Partial<Note>;
      if (kind === 'checklist') {
        const items = textToItems(note.body, newId);
        if (items === null) return 'tooLong';
        converted = { kind, items, body: '' };
      } else {
        converted = { kind, body: itemsToText(note.items), items: [] };
      }
      await this.deps.notes.upsert({ ...note, ...converted, updatedAt: this.deps.clock() });
      return 'ok';
    });
  }

  /** The note, or null when it is missing or deleted. */
  getNote(id: string): Promise<Note | null> {
    return this.deps.notes.get(id);
  }

  /**
   * Tombstones the note, then unlinks its reminders (which otherwise stay as they are). A failed
   * unlink is only reported: a link to a deleted note reads as no link.
   */
  async remove(id: string): Promise<void> {
    await this.write(async () => {
      await this.deps.notes.tombstone(id, this.deps.clock());
    });
    try {
      await this.deps.unlinkNote(id);
    } catch (e: unknown) {
      telemetry.captureException(e, { op: 'notes.unlink' });
    }
  }

  /** `remove` for many notes: one write tombstones them all, then each note's reminders are unlinked. */
  async removeMany(ids: readonly string[]): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    await this.write(async () => {
      const now = this.deps.clock();
      for (const id of unique) await this.deps.notes.tombstone(id, now);
    });
    for (const id of unique) {
      try {
        await this.deps.unlinkNote(id);
      } catch (e: unknown) {
        telemetry.captureException(e, { op: 'notes.unlink' });
      }
    }
  }

  /**
   * Pins or unpins many notes in one write and returns the ids whose pin changed. Pinned notes go
   * after the current pinned ones, in the order of `ids`. Archived notes are left alone, like `pin`.
   */
  setPinnedMany(ids: readonly string[], pinned: boolean): Promise<string[]> {
    return this.write(async () => {
      const all = await this.deps.notes.listAll();
      const byId = new Map(all.map((n) => [n.id, n]));
      const now = this.deps.clock();
      let top = Math.max(0, ...all.filter((n) => n.pinned).map((n) => n.pinnedPosition ?? 0));
      const changed: string[] = [];
      for (const id of new Set(ids)) {
        const note = byId.get(id);
        if (!note || note.pinned === pinned || (pinned && note.archived)) continue;
        const pinnedPosition = pinned ? ++top : null;
        await this.deps.notes.upsert({ ...note, pinned, pinnedPosition, pinUpdatedAt: now });
        changed.push(id);
      }
      return changed;
    });
  }

  /** `beforeId` ends up directly above the note (null = top), `afterId` directly below (null = bottom). */
  move(id: string, section: NoteSection, beforeId: string | null, afterId: string | null): Promise<void> {
    return this.write(async () => {
      const now = this.deps.clock();
      const all = await this.deps.notes.listAll();
      const note = all.find((n) => n.id === id);
      if (!note) return;
      const pinnedSection = section === 'pinned';
      const posOf = (n: Note): number => (pinnedSection ? (n.pinnedPosition ?? 0) : n.position);
      const lookup = (nid: string | null): number | null => {
        const n = nid === null ? undefined : all.find((x) => x.id === nid);
        return n ? posOf(n) : null;
      };
      const position = positionBetween(lookup(beforeId), lookup(afterId));
      const moved: Note = pinnedSection
        ? { ...note, pinnedPosition: position, pinUpdatedAt: now }
        : { ...note, position, positionUpdatedAt: now };
      await this.deps.notes.upsert(moved);
      const members = all
        .map((n) => (n.id === id ? moved : n))
        .filter((n) => !pinnedSection || (n.pinned && !n.archived && n.pinnedPosition !== null));
      if (needsRenumber(members.map(posOf))) {
        const ordered = [...members].sort((a, b) => posOf(a) - posOf(b) || (a.id < b.id ? -1 : 1));
        await this.deps.notes.renumber(
          ordered.map((n) => n.id),
          pinnedSection ? 'pinnedPosition' : 'position',
          now,
        );
      }
    });
  }

  /** Every non-deleted note, archived included. */
  listNotes(): Promise<Note[]> {
    return this.deps.notes.listAll();
  }

  listCategories(): Promise<NoteCategory[]> {
    return this.deps.categories.listAll();
  }

  createCategory(draft: CategoryDraft): Promise<NoteCategory> {
    return this.write(async () => {
      const now = this.deps.clock();
      const all = await this.deps.categories.listAll();
      const category: NoteCategory = {
        id: newId(),
        name: draft.name.trim(),
        defaultKey: null,
        color: draft.color,
        icon: draft.icon,
        position: Math.max(0, ...all.map((c) => c.position)) + 1,
        createdAt: now,
        updatedAt: now,
        positionUpdatedAt: now,
        deletedAt: null,
      };
      await this.deps.categories.upsert(category);
      return category;
    });
  }

  updateCategory(id: string, patch: CategoryPatch): Promise<void> {
    return this.write(async () => {
      const category = await this.deps.categories.get(id);
      if (!category) return;
      const next = { ...category, ...patch, updatedAt: this.deps.clock() };
      if (typeof patch.name === 'string') next.name = patch.name.trim();
      await this.deps.categories.upsert(next);
    });
  }

  moveCategory(id: string, beforeId: string | null, afterId: string | null): Promise<void> {
    return this.write(async () => {
      const now = this.deps.clock();
      const all = await this.deps.categories.listAll();
      const category = all.find((c) => c.id === id);
      if (!category) return;
      const lookup = (cid: string | null): number | null => all.find((c) => c.id === cid)?.position ?? null;
      const moved = { ...category, position: positionBetween(lookup(beforeId), lookup(afterId)), positionUpdatedAt: now };
      const next = all.map((c) => (c.id === id ? moved : c));
      if (needsRenumber(next.map((c) => c.position))) {
        const ordered = [...next].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
        for (const [i, c] of ordered.entries()) {
          await this.deps.categories.upsert({ ...c, position: i + 1, positionUpdatedAt: now });
        }
      } else {
        await this.deps.categories.upsert(moved);
      }
    });
  }

  /** Tombstones the category and detaches its notes, together. */
  deleteCategory(id: string): Promise<void> {
    return this.write(async () => {
      const now = this.deps.clock();
      await this.deps.categories.tombstone(id, now);
      await this.deps.notes.clearCategory(id, now);
    });
  }

  /** Name clash among live categories, compared by display name in the language of `t`. */
  async categoryNameTaken(name: string, t: TFunction, exceptId?: string): Promise<boolean> {
    const wanted = normalizeForSearch(name.trim());
    const all = await this.deps.categories.listAll();
    return all.some((c) => c.id !== exceptId && normalizeForSearch(categoryDisplayName(c, t).trim()) === wanted);
  }

  seedDefaults(): Promise<void> {
    return this.write(async () => {
      await this.deps.categories.seedDefaults(this.deps.clock());
    });
  }

  /**
   * Merges notes and categories pulled from the cloud, REMOTE_APPLY_CHUNK docs per transaction (categories first),
   * so a note save waits behind one chunk at most. Notifies once when anything changed, and tells an open editor
   * which notes changed or were deleted. Returns the number of rows written.
   */
  async applyRemote(changes: { notes: Note[]; categories: NoteCategory[] }): Promise<number> {
    const chunks: { notes: Note[]; categories: NoteCategory[] }[] = [];
    for (let i = 0; i < changes.categories.length; i += REMOTE_APPLY_CHUNK) {
      chunks.push({ notes: [], categories: changes.categories.slice(i, i + REMOTE_APPLY_CHUNK) });
    }
    for (let i = 0; i < changes.notes.length; i += REMOTE_APPLY_CHUNK) {
      chunks.push({ notes: changes.notes.slice(i, i + REMOTE_APPLY_CHUNK), categories: [] });
    }
    let applied = 0;
    const changed: string[] = [];
    const deleted: string[] = [];
    try {
      for (const chunk of chunks) {
        const result = await this.transaction(() => this.sync.applyRemoteNotes(chunk));
        applied += result.applied;
        changed.push(...result.changedNoteIds);
        deleted.push(...result.deletedNoteIds);
      }
    } finally {
      // Chunks already committed are shown even when a later one failed.
      if (applied > 0) {
        notifyChanged();
        publishRemoteNoteChanges({ changed, deleted });
      }
    }
    return applied;
  }

  private update(id: string, patchOf: (n: Note, now: number) => Partial<Note>): Promise<void> {
    return this.write(async () => {
      const note = await this.deps.notes.get(id);
      if (!note) return;
      const now = this.deps.clock();
      await this.deps.notes.upsert({ ...note, ...patchOf(note, now), updatedAt: now });
    });
  }

  /** `op` in one transaction, on the shared queue (never call from inside another queued op). */
  private transaction<T>(op: () => Promise<T>): Promise<T> {
    return this.queue.run(async () => {
      let result!: T;
      await this.deps.db.withTransactionAsync(async () => {
        result = await op();
      });
      return result;
    });
  }

  /** A serialized write in one transaction that notifies listeners once it has committed. */
  private async write<T>(op: () => Promise<T>): Promise<T> {
    const result = await this.transaction(op);
    notifyChanged();
    return result;
  }
}
