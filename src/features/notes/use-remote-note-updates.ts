import { useEffect, useRef } from 'react';

import { subscribeRemoteNoteChanges } from '@/data/remote-note-changes';

type Handlers = {
  /** Another device changed the note and a pull stored it here. */
  onEdit: () => void;
  /** Another device deleted the note and a pull stored the deletion here. */
  onDelete: () => void;
};

/** Calls the handlers when a pull changes or deletes the open note (`id`; null for a note not stored yet). */
export const useRemoteNoteUpdates = (id: string | null, handlers: Handlers): void => {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    if (id === null) return;
    return subscribeRemoteNoteChanges(({ changed, deleted }) => {
      if (deleted.includes(id)) latest.current.onDelete();
      else if (changed.includes(id)) latest.current.onEdit();
    });
  }, [id]);
};
