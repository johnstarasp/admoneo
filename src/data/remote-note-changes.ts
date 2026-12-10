/** Notes a pull changed (`changed`, deletions included) or deleted (`deleted`) on this device. */
export type RemoteNoteChanges = { changed: string[]; deleted: string[] };

const listeners = new Set<(e: RemoteNoteChanges) => void>();

/** The open note editor listens, so it can take a remote edit or warn about a remote delete. */
export const subscribeRemoteNoteChanges = (listener: (e: RemoteNoteChanges) => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const publishRemoteNoteChanges = (e: RemoteNoteChanges): void => {
  for (const l of [...listeners]) l(e);
};
