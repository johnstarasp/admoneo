import type { NoteCategory } from '@/domain/notes';

/** Same category look: id, colour, icon and name (data reloads hand over new but equal objects). */
export const sameCategory = (a: NoteCategory | undefined, b: NoteCategory | undefined): boolean =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.id === b.id &&
    a.color === b.color &&
    a.icon === b.icon &&
    a.name === b.name &&
    a.defaultKey === b.defaultKey);
