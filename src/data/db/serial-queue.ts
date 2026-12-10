/**
 * One queue per database connection. expo-sqlite's `withTransactionAsync` is not exclusive: any query that runs while
 * a transaction is open joins it. ReminderService and NoteService share one connection, so all their writes (and the
 * sync's outbox reads and remote applies) take turns here: a transaction never nests, and the global
 * `applying_remote` flag never leaks onto another service's write.
 */
export type SerialQueue = {
  /** Runs `op` after every previously queued op settles; a failure never blocks the queue. Never nest calls. */
  run<T>(op: () => Promise<T>): Promise<T>;
};

export const createSerialQueue = (): SerialQueue => {
  let tail: Promise<void> = Promise.resolve();
  return {
    run: <T,>(op: () => Promise<T>): Promise<T> => {
      const result = tail.then(op);
      tail = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
};
