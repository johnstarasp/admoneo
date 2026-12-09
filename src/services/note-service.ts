import type { TFunction } from 'i18next';

import { notifyChanged } from '@/data/changes';
import type { Db } from '@/data/db/types';
import type { NoteCategoryRepository } from '@/data/note-category-repository';
import type { NoteRepository } from '@/data/note-repository';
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
};

export type NoteSection = 'pinned' | 'rest';
/** `tooLong`: the text needs more checklist items than a checklist holds, so nothing was changed. */
export type SetKindResult = 'ok' | 'tooLong';
/** What Save stores for a new note. */
export type NewNote = Pick<Note, 'kind' | 'title' | 'body' | 'items' | 'categoryId'>;
export type NotePatch = Partial<Pick<Note, 'title' | 'body' | 'items' | 'categoryId'>>;
export type CategoryDraft = { name: string; color: CategoryColor; icon: CategoryIcon };
export type CategoryPatch = Partial<Pick<NoteCategory, 'name' | 'color' | 'icon'>>;

/** The only place notes and note categories change. Writes run one at a time and notify once. */
export class NoteService {
  private tail: Promise<void> = Promise.resolve();

  constructor(private readonly deps: NoteServiceDeps) {}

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
      await this.deps.notes.upsert({ ...note, pinned, pinnedPosition, updatedAt: this.deps.clock() });
    });
  }

  archive(id: string, archived: boolean): Promise<void> {
    return this.update(id, (n) => (archived ? { archived, pinned: false, pinnedPosition: null } : { archived }));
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
        ? { ...note, pinnedPosition: position, updatedAt: now }
        : { ...note, position, updatedAt: now };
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
      const moved = { ...category, position: positionBetween(lookup(beforeId), lookup(afterId)), updatedAt: now };
      const next = all.map((c) => (c.id === id ? moved : c));
      if (needsRenumber(next.map((c) => c.position))) {
        const ordered = [...next].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
        await this.deps.db.withTransactionAsync(async () => {
          for (const [i, c] of ordered.entries()) {
            await this.deps.categories.upsert({ ...c, position: i + 1, updatedAt: now });
          }
        });
      } else {
        await this.deps.categories.upsert(moved);
      }
    });
  }

  /** Tombstones the category and detaches its notes, together. */
  deleteCategory(id: string): Promise<void> {
    return this.write(async () => {
      const now = this.deps.clock();
      await this.deps.db.withTransactionAsync(async () => {
        await this.deps.categories.tombstone(id, now);
        await this.deps.notes.clearCategory(id, now);
      });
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

  private update(id: string, patchOf: (n: Note) => Partial<Note>): Promise<void> {
    return this.write(async () => {
      const note = await this.deps.notes.get(id);
      if (!note) return;
      await this.deps.notes.upsert({ ...note, ...patchOf(note), updatedAt: this.deps.clock() });
    });
  }

  /** A serialized write that notifies listeners once it has settled. */
  private write<T>(op: () => Promise<T>): Promise<T> {
    const run = this.tail.then(async () => {
      const result = await op();
      notifyChanged();
      return result;
    });
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
