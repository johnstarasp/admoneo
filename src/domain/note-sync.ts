import {
  searchTextOf,
  type CategoryColor,
  type ChecklistItem,
  type DefaultCategoryKey,
  type Note,
  type NoteCategory,
  type NoteKind,
} from './notes';
import { CATEGORY_COLOR_KEYS, DEFAULT_CATEGORY_KEYS, NOTE_SYNC_LIMITS } from './notes-constants';
import { SYNC_DOC_VERSION } from './sync-docs';

/**
 * The cloud form of a note. Three field groups merge on their own clocks (spec 2026-12-10-notes-sync §5.2):
 * content on `updatedAt`, My order on `positionUpdatedAt`, the pin on `pinUpdatedAt`.
 */
export type NoteDoc = {
  v: number;
  kind: NoteKind;
  title: string;
  body: string;
  items: ChecklistItem[];
  categoryId: string | null;
  archived: boolean;
  pinned: boolean;
  pinnedPosition: number | null;
  position: number;
  createdAt: number;
  updatedAt: number;
  positionUpdatedAt: number;
  pinUpdatedAt: number;
  deletedAt: number | null;
};

export type CategoryDoc = {
  v: number;
  name: string | null;
  defaultKey: DefaultCategoryKey | null;
  color: CategoryColor;
  icon: string;
  position: number;
  createdAt: number;
  updatedAt: number;
  positionUpdatedAt: number;
  deletedAt: number | null;
};

/** A tombstone goes to the backup without its text: a deleted note keeps nothing readable in the cloud. */
export const toNoteDoc = (n: Note): NoteDoc => {
  const deleted = n.deletedAt !== null;
  return {
    v: SYNC_DOC_VERSION,
    kind: n.kind,
    title: deleted ? '' : n.title,
    body: deleted ? '' : n.body,
    items: deleted ? [] : n.items.map(({ id, text, done }) => ({ id, text, done })),
    categoryId: deleted ? null : n.categoryId,
    archived: n.archived,
    pinned: n.pinned,
    pinnedPosition: n.pinnedPosition,
    position: n.position,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
    positionUpdatedAt: n.positionUpdatedAt,
    pinUpdatedAt: n.pinUpdatedAt,
    deletedAt: n.deletedAt,
  };
};

export const toCategoryDoc = (c: NoteCategory): CategoryDoc => ({
  v: SYNC_DOC_VERSION,
  name: c.deletedAt !== null ? null : c.name,
  defaultKey: c.defaultKey,
  color: c.color,
  icon: c.icon,
  position: c.position,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
  positionUpdatedAt: c.positionUpdatedAt,
  deletedAt: c.deletedAt,
});

type Obj = Record<string, unknown>;

const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isNumOrNull = (x: unknown): x is number | null => x === null || isNum(x);
const isStr = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max;
const isId = (x: unknown): x is string => isStr(x, NOTE_SYNC_LIMITS.id) && x !== '';
const supportedVersion = (v: unknown): boolean =>
  isNum(v) && Number.isInteger(v) && v >= 1 && v <= SYNC_DOC_VERSION;

const parseItems = (x: unknown): ChecklistItem[] | null => {
  if (!Array.isArray(x) || x.length > NOTE_SYNC_LIMITS.items) return null;
  const seen = new Set<string>();
  const out: ChecklistItem[] = [];
  for (const i of x) {
    if (!isObj(i) || !isId(i.id) || !isStr(i.text, NOTE_SYNC_LIMITS.itemText) || typeof i.done !== 'boolean') return null;
    if (seen.has(i.id)) return null;
    seen.add(i.id);
    out.push({ id: i.id, text: i.text, done: i.done });
  }
  return out;
};

/** Null for anything that is not a well-formed, supported note document. */
export const fromNoteDoc = (id: string, d: unknown): Note | null => {
  if (!isObj(d) || !supportedVersion(d.v)) return null;
  if (d.kind !== 'text' && d.kind !== 'checklist') return null;
  if (!isStr(d.title, NOTE_SYNC_LIMITS.title) || !isStr(d.body, NOTE_SYNC_LIMITS.body)) return null;
  const items = parseItems(d.items);
  if (!items) return null;
  if (d.categoryId !== null && !isId(d.categoryId)) return null;
  if (typeof d.archived !== 'boolean' || typeof d.pinned !== 'boolean') return null;
  if (!isNum(d.position) || !isNumOrNull(d.pinnedPosition)) return null;
  if (!isNum(d.createdAt) || !isNum(d.updatedAt) || !isNum(d.positionUpdatedAt) || !isNum(d.pinUpdatedAt)) return null;
  if (!isNumOrNull(d.deletedAt)) return null;
  const note: Note = {
    id,
    kind: d.kind,
    title: d.title,
    body: d.body,
    items,
    categoryId: d.categoryId,
    pinned: d.pinned,
    archived: d.archived,
    position: d.position,
    pinnedPosition: d.pinnedPosition,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    positionUpdatedAt: d.positionUpdatedAt,
    pinUpdatedAt: d.pinUpdatedAt,
    deletedAt: d.deletedAt,
    searchText: '',
  };
  return { ...note, searchText: searchTextOf(note) };
};

/** Null for anything that is not a well-formed, supported category document. */
export const fromCategoryDoc = (id: string, d: unknown): NoteCategory | null => {
  if (!isObj(d) || !supportedVersion(d.v)) return null;
  if (d.name !== null && !isStr(d.name, NOTE_SYNC_LIMITS.categoryName)) return null;
  const { defaultKey, color } = d;
  if (defaultKey !== null && !DEFAULT_CATEGORY_KEYS.includes(defaultKey as DefaultCategoryKey)) return null;
  if (!CATEGORY_COLOR_KEYS.includes(color as CategoryColor)) return null;
  if (!isStr(d.icon, NOTE_SYNC_LIMITS.icon) || d.icon === '') return null;
  if (!isNum(d.position) || !isNum(d.createdAt) || !isNum(d.updatedAt) || !isNum(d.positionUpdatedAt)) return null;
  if (!isNumOrNull(d.deletedAt)) return null;
  return {
    id,
    name: d.name,
    defaultKey: defaultKey as DefaultCategoryKey | null,
    color: color as CategoryColor,
    icon: d.icon,
    position: d.position,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    positionUpdatedAt: d.positionUpdatedAt,
    deletedAt: d.deletedAt,
  };
};

/**
 * Which side of one field group wins (true: `remote`). The later clock wins; a tie with different values goes to the
 * greater serialized value, so two devices merging the same pair always agree.
 */
const remoteGroupWins = (localAt: number, remoteAt: number, local: unknown, remote: unknown): boolean => {
  if (remoteAt !== localAt) return remoteAt > localAt;
  const l = JSON.stringify(local);
  const r = JSON.stringify(remote);
  return r > l;
};

/** Items as plain tuples, so key order in stored JSON never matters. */
const itemTuples = (items: ChecklistItem[]) => items.map((i) => [i.id, i.text, i.done]);

const noteContent = (n: Note) => [n.kind, n.title, n.body, itemTuples(n.items), n.categoryId, n.archived];
const notePin = (n: Note) => [n.pinned, n.pinnedPosition];

/** The deleted side wins outright; between two tombstones the merge is the same on both devices. */
const pickDeleted = <T extends { deletedAt: number | null }>(local: T, remote: T): T | null => {
  if (local.deletedAt === null && remote.deletedAt === null) return null;
  if (local.deletedAt === null) return remote;
  if (remote.deletedAt === null) return local;
  return remote.deletedAt < local.deletedAt ? remote : local;
};

/**
 * The note both devices end with: a tombstone wins over a live note; otherwise each field group (content, My order,
 * pin) comes from the side whose clock is later. Returns `local` itself when nothing changes.
 */
export const mergeNote = (local: Note | null, remote: Note): Note => {
  if (!local) return remote;
  const deleted = pickDeleted(local, remote);
  if (deleted) return deleted === local || sameNote(local, deleted) ? local : deleted;
  const content = remoteGroupWins(local.updatedAt, remote.updatedAt, noteContent(local), noteContent(remote)) ? remote : local;
  const order = remoteGroupWins(local.positionUpdatedAt, remote.positionUpdatedAt, local.position, remote.position)
    ? remote
    : local;
  const pin = remoteGroupWins(local.pinUpdatedAt, remote.pinUpdatedAt, notePin(local), notePin(remote)) ? remote : local;
  if (content === local && order === local && pin === local) return local;
  const merged: Note = {
    ...local,
    kind: content.kind,
    title: content.title,
    body: content.body,
    items: content.items,
    categoryId: content.categoryId,
    archived: content.archived,
    updatedAt: content.updatedAt,
    searchText: content.searchText,
    position: order.position,
    positionUpdatedAt: order.positionUpdatedAt,
    pinned: pin.pinned,
    pinnedPosition: pin.pinnedPosition,
    pinUpdatedAt: pin.pinUpdatedAt,
    createdAt: Math.min(local.createdAt, remote.createdAt),
  };
  return sameNote(local, merged) ? local : merged;
};

const categoryContent = (c: NoteCategory) => [c.name, c.defaultKey, c.color, c.icon];

/** As `mergeNote`, with two groups: content (name, colour, icon) and order. */
export const mergeCategory = (local: NoteCategory | null, remote: NoteCategory): NoteCategory => {
  if (!local) return remote;
  const deleted = pickDeleted(local, remote);
  if (deleted) return deleted === local || sameCategory(local, deleted) ? local : deleted;
  const content = remoteGroupWins(local.updatedAt, remote.updatedAt, categoryContent(local), categoryContent(remote))
    ? remote
    : local;
  const order = remoteGroupWins(local.positionUpdatedAt, remote.positionUpdatedAt, local.position, remote.position)
    ? remote
    : local;
  if (content === local && order === local) return local;
  const merged: NoteCategory = {
    ...local,
    name: content.name,
    defaultKey: content.defaultKey,
    color: content.color,
    icon: content.icon,
    updatedAt: content.updatedAt,
    position: order.position,
    positionUpdatedAt: order.positionUpdatedAt,
    createdAt: Math.min(local.createdAt, remote.createdAt),
  };
  return sameCategory(local, merged) ? local : merged;
};

/** Every stored field, tombstone content included (the search key is derived, so it is not compared). */
const storedFields = (n: Note) => [
  n.id,
  n.kind,
  n.title,
  n.body,
  itemTuples(n.items),
  n.categoryId,
  n.archived,
  n.pinned,
  n.pinnedPosition,
  n.position,
  n.createdAt,
  n.updatedAt,
  n.positionUpdatedAt,
  n.pinUpdatedAt,
  n.deletedAt,
];

/** Equal as stored and synced. */
export const sameNote = (a: Note, b: Note): boolean => JSON.stringify(storedFields(a)) === JSON.stringify(storedFields(b));

export const sameCategory = (a: NoteCategory, b: NoteCategory): boolean =>
  a.id === b.id &&
  a.name === b.name &&
  a.defaultKey === b.defaultKey &&
  a.color === b.color &&
  a.icon === b.icon &&
  a.position === b.position &&
  a.createdAt === b.createdAt &&
  a.updatedAt === b.updatedAt &&
  a.positionUpdatedAt === b.positionUpdatedAt &&
  a.deletedAt === b.deletedAt;

/**
 * Equal as pushed: what decides whether the local row still needs pushing after a merge. Tombstones compare without
 * their text, so a stripped tombstone read back from the backup matches the local one.
 */
export const sameNoteDoc = (a: Note, b: Note): boolean =>
  a.id === b.id && JSON.stringify(docFields(toNoteDoc(a))) === JSON.stringify(docFields(toNoteDoc(b)));

const docFields = (d: NoteDoc) => [{ ...d, items: itemTuples(d.items) }];

export const sameCategoryDoc = (a: NoteCategory, b: NoteCategory): boolean =>
  a.id === b.id && JSON.stringify(toCategoryDoc(a)) === JSON.stringify(toCategoryDoc(b));
