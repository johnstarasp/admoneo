import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import type { NoteCategory } from '@/domain/notes';
import { useServices } from '@/services/app-services';
import { telemetry } from '@/services/telemetry';

/** What the editor sheet is showing: a blank new category, or an existing one. */
export type EditorTarget = { kind: 'new' } | { kind: 'edit'; category: NoteCategory };

export type CategoriesViewModel = {
  /** Live categories in their display order (a drop shows at once). */
  categories: NoteCategory[];
  /** False until the first load resolves, so the empty state never flashes. */
  isLoaded: boolean;
  editor: EditorTarget | null;
  openNew: () => void;
  openEdit: (id: string) => void;
  closeEditor: () => void;
  /** A drop: shows the new order at once, then persists it. Stable identity. */
  onMove: (fromIndex: number, toIndex: number) => void;
  /** Move up (-1) or down (+1) one place (the rows' accessibility actions). Stable identity. */
  onMoveStep: (id: string, step: -1 | 1) => void;
};

/** The optimistic order, valid only for the query result it was made from: the next result replaces it. */
type Optimistic = { base: NoteCategory[] | undefined; ids: string[] };

export const useCategoriesViewModel = (): CategoriesViewModel => {
  const { notes: service } = useServices();
  const load = useCallback(() => service.listCategories(), [service]);
  const { data, error } = useLiveQuery(load);
  const isLoaded = data !== undefined || error !== null;
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [optimisticState, setOptimistic] = useState<Optimistic | null>(null);

  const stored = useMemo(
    () => (data ?? []).filter((c) => c.deletedAt === null).sort((a, b) => a.position - b.position),
    [data],
  );
  const optimistic = optimisticState && optimisticState.base === data ? optimisticState : null;
  const categories = useMemo(() => {
    if (!optimistic) return stored;
    const rank = new Map(optimistic.ids.map((id, i) => [id, i]));
    const at = (c: NoteCategory) => rank.get(c.id) ?? Number.MAX_SAFE_INTEGER;
    return stored
      .map((c, i) => ({ c, i }))
      .sort((a, b) => at(a.c) - at(b.c) || a.i - b.i)
      .map(({ c }) => c);
  }, [stored, optimistic]);

  const move = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || !categories[fromIndex] || toIndex < 0 || toIndex >= categories.length) return;
    const ids = categories.map((c) => c.id);
    const [id] = ids.splice(fromIndex, 1);
    ids.splice(toIndex, 0, id);
    setOptimistic({ base: data, ids });
    service
      .moveCategory(id, ids[toIndex - 1] ?? null, ids[toIndex + 1] ?? null)
      .catch((e: unknown) => telemetry.captureException(e, { op: 'categories.move' }));
  };
  const moveStep = (id: string, step: -1 | 1) => {
    const from = categories.findIndex((c) => c.id === id);
    if (from >= 0) move(from, from + step);
  };
  // Stable handlers for the memoized rows, always running the latest render's logic.
  const latest = useRef({ move, moveStep });
  useEffect(() => {
    latest.current = { move, moveStep };
  });
  const onMove = useCallback((from: number, to: number) => latest.current.move(from, to), []);
  const onMoveStep = useCallback((id: string, step: -1 | 1) => latest.current.moveStep(id, step), []);

  const openNew = useCallback(() => setEditor({ kind: 'new' }), []);
  const openEdit = useCallback(
    (id: string) => {
      const category = stored.find((c) => c.id === id);
      if (category) setEditor({ kind: 'edit', category });
    },
    [stored],
  );
  const closeEditor = useCallback(() => setEditor(null), []);

  return { categories, isLoaded, editor, openNew, openEdit, closeEditor, onMove, onMoveStep };
};
