import type { Note } from '@/domain/notes';

export type MoveAnchors = { id: string; beforeId: string | null; afterId: string | null };

/**
 * Where a dragged note lands in its section's FULL order, from a move in the VISIBLE (filtered) list.
 * The note goes right next to the visible neighbour it was dropped against: moving up, directly above the
 * note now below it; moving down, directly below the note now above it. Hidden notes keep their order, and
 * the ids handed to the service are real full-order neighbours, so no position can tie with a hidden note.
 * Null when nothing moves.
 */
export const moveAnchors = (full: readonly Note[], visible: readonly Note[], from: number, to: number): MoveAnchors | null => {
  const moved = visible[from];
  if (!moved || from === to || to < 0 || to >= visible.length) return null;
  const after = visible.filter((n) => n.id !== moved.id);
  after.splice(to, 0, moved);
  const above = after[to - 1] ?? null;
  const below = after[to + 1] ?? null;
  const others = full.filter((n) => n.id !== moved.id);
  /** The full-order note `step` places from `n` (null at either end). */
  const neighbour = (n: Note, step: 1 | -1): string | null => {
    const i = others.findIndex((o) => o.id === n.id);
    return i < 0 ? null : (others[i + step]?.id ?? null);
  };
  const anchorBelow = (b: Note): MoveAnchors => ({ id: moved.id, beforeId: neighbour(b, -1), afterId: b.id });
  const anchorAbove = (a: Note): MoveAnchors => ({ id: moved.id, beforeId: a.id, afterId: neighbour(a, 1) });
  const movingUp = to < from;
  if (movingUp && below) return anchorBelow(below);
  if (above) return anchorAbove(above);
  return below ? anchorBelow(below) : null;
};
