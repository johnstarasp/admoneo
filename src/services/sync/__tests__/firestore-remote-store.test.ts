import * as fs from '@react-native-firebase/firestore';

import { toCategoryDoc, toNoteDoc } from '@/domain/note-sync';
import { toOccurrenceDoc, toReminderDoc } from '@/domain/sync-docs';
import { makeCategory, makeNote, makeOccurrence, makeReminder } from '@test/support/fixtures';

import { createFirestoreRemoteStore } from '../firestore-remote-store';
import { PULL_OVERLAP_MS, PULL_PAGE_SIZE, PUSH_BATCH_SIZE, REMOTE_TIMEOUT_MS } from '../remote-store';

const m = fs as unknown as Record<string, jest.Mock> & { Timestamp: typeof fs.Timestamp };
const ts = (ms: number) => m.Timestamp.fromMillis(ms);

type Batch = { set: jest.Mock; delete: jest.Mock; commit: jest.Mock };
function recordBatches(): Batch[] {
  const batches: Batch[] = [];
  m.writeBatch.mockImplementation(() => {
    const b = { set: jest.fn(), delete: jest.fn(), commit: jest.fn(() => Promise.resolve()) };
    batches.push(b);
    return b;
  });
  return batches;
}

const snap = (id: string, data: unknown) => ({ id, data: () => data });
const page = (...docs: ReturnType<typeof snap>[]) => ({ docs, empty: docs.length === 0, size: docs.length });

beforeEach(() => {
  m.getDocs.mockReset();
  m.getDocs.mockResolvedValue(page());
  m.query.mockClear();
  m.where.mockClear();
});

describe('push', () => {
  it('commits each collection in batches of at most 400 at users/{uid}/{collection}/{id} with serverTimestamp', async () => {
    const batches = recordBatches();
    const reminders = Array.from({ length: 450 }, (_, i) => makeReminder({ id: `r${i}` }));
    const occurrences = Array.from({ length: 150 }, (_, i) => makeOccurrence({ id: `o${i}`, reminderId: 'r0' }));

    await createFirestoreRemoteStore().push('u1', { reminders, occurrences, notes: [], categories: [] });

    expect(batches).toHaveLength(3);
    expect(batches.map((b) => b.set.mock.calls.length)).toEqual([PUSH_BATCH_SIZE, 50, 150]);
    batches.forEach((b) => expect(b.commit).toHaveBeenCalledTimes(1));
    const sentinel = m.serverTimestamp();
    const [ref, data] = batches[0].set.mock.calls[0];
    expect(ref).toEqual({ path: 'users/u1/reminders/r0' });
    expect(data).toEqual({ ...toReminderDoc(reminders[0]), syncedAt: sentinel });
    const [oref, odata] = batches[2].set.mock.calls[149];
    expect(oref).toEqual({ path: 'users/u1/occurrences/o149' });
    expect(odata).toEqual({ ...toOccurrenceDoc(occurrences[149]), syncedAt: sentinel });
  });

  it('writes nothing for empty changes', async () => {
    const batches = recordBatches();
    await createFirestoreRemoteStore().push('u1', { reminders: [], occurrences: [], notes: [], categories: [] });
    expect(batches).toHaveLength(0);
  });

  it('rejects when a commit hangs past the timeout', async () => {
    jest.useFakeTimers();
    try {
      m.writeBatch.mockImplementation(() => ({
        set: jest.fn(),
        delete: jest.fn(),
        commit: jest.fn(() => new Promise<void>(() => undefined)),
      }));
      const p = createFirestoreRemoteStore().push('u1', { reminders: [makeReminder()], occurrences: [], notes: [], categories: [] });
      const assertion = expect(p).rejects.toThrow(/timed out/i);
      await jest.advanceTimersByTimeAsync(REMOTE_TIMEOUT_MS);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('push denied by the security rules', () => {
  const denied = Object.assign(new Error('denied'), { code: 'firestore/permission-denied' });

  it('retries a denied batch doc by doc, skipping the docs denied on their own', async () => {
    const batches: Batch[] = [];
    m.writeBatch.mockImplementation(() => {
      const b: Batch = {
        set: jest.fn(),
        delete: jest.fn(),
        commit: jest.fn(() => {
          const paths = b.set.mock.calls.map(([ref]) => ref.path as string);
          return paths.includes('users/u1/reminders/bad') ? Promise.reject(denied) : Promise.resolve();
        }),
      };
      batches.push(b);
      return b;
    });
    const reminders = ['a', 'bad', 'c'].map((id) => makeReminder({ id }));

    const result = await createFirestoreRemoteStore().push('u1', { reminders, occurrences: [], notes: [], categories: [] });

    expect(result).toEqual({ rejected: 1, deferred: [] });
    const committedSingles = batches.slice(1).filter((b) => b.set.mock.calls.length === 1);
    expect(committedSingles.map((b) => b.set.mock.calls[0][0].path)).toEqual([
      'users/u1/reminders/a',
      'users/u1/reminders/bad',
      'users/u1/reminders/c',
    ]);
  });

  it('a batch whose docs are all denied one by one is refused as a whole: its rows are deferred, not dropped', async () => {
    m.writeBatch.mockImplementation(() => ({ set: jest.fn(), delete: jest.fn(), commit: jest.fn(() => Promise.reject(denied)) }));
    const reminders = ['a', 'b'].map((id) => makeReminder({ id }));
    await expect(createFirestoreRemoteStore().push('u1', { reminders, occurrences: [], notes: [], categories: [] })).resolves.toEqual({
      rejected: 0,
      deferred: [
        { kind: 'reminder', id: 'a' },
        { kind: 'reminder', id: 'b' },
      ],
    });
  });

  it('rules not deployed for notes yet: notes are deferred after a short probe while reminders still go through', async () => {
    const batches: Batch[] = [];
    m.writeBatch.mockImplementation(() => {
      const b: Batch = {
        set: jest.fn(),
        delete: jest.fn(),
        commit: jest.fn(() =>
          b.set.mock.calls.some(([ref]) => (ref.path as string).includes('/notes/')) ? Promise.reject(denied) : Promise.resolve(),
        ),
      };
      batches.push(b);
      return b;
    });
    const notes = Array.from({ length: 450 }, (_, i) => makeNote({ id: `n${i}` }));
    const result = await createFirestoreRemoteStore().push('u1', { reminders: [makeReminder()], occurrences: [], notes, categories: [] });
    expect(result.rejected).toBe(0);
    expect(result.deferred).toHaveLength(450);
    expect(result.deferred[0]).toEqual({ kind: 'note', id: 'n0' });
    // One denied batch and three single-doc probes, then nothing more for notes; the reminder batch commits.
    const notesCommits = batches.filter((b) => b.set.mock.calls.some(([ref]) => (ref.path as string).includes('/notes/')));
    expect(notesCommits).toHaveLength(4);
    expect(batches.some((b) => b.set.mock.calls.some(([ref]) => ref.path === 'users/u1/reminders/r1'))).toBe(true);
  });

  it('writes notes and categories as their docs', async () => {
    const batches = recordBatches();
    const note = makeNote({ id: 'n1', title: 'Shop' });
    const category = makeCategory({ id: 'c1' });
    await createFirestoreRemoteStore().push('u1', { reminders: [], occurrences: [], notes: [note], categories: [category] });
    const sets = batches.flatMap((b) => b.set.mock.calls);
    expect(sets.map(([ref]) => ref.path)).toEqual(['users/u1/noteCategories/c1', 'users/u1/notes/n1']);
    expect(sets[1][1]).toEqual({ ...toNoteDoc(note), syncedAt: m.serverTimestamp() });
    expect(sets[0][1]).toEqual({ ...toCategoryDoc(category), syncedAt: m.serverTimestamp() });
  });

  it('a successful push reports nothing rejected', async () => {
    recordBatches();
    await expect(createFirestoreRemoteStore().push('u1', { reminders: [makeReminder()], occurrences: [], notes: [], categories: [] })).resolves.toEqual({
      rejected: 0,
      deferred: [],
    });
  });

  it('any other commit error still fails the push', async () => {
    m.writeBatch.mockImplementation(() => ({
      set: jest.fn(),
      delete: jest.fn(),
      commit: jest.fn(() => Promise.reject(Object.assign(new Error('offline'), { code: 'firestore/unavailable' }))),
    }));
    await expect(createFirestoreRemoteStore().push('u1', { reminders: [makeReminder()], occurrences: [], notes: [], categories: [] })).rejects.toThrow(
      'offline',
    );
  });
});

describe('pruneHistory', () => {
  it('deletes settled occurrence docs with fireAt < before, at most one batch, from a single-field query', async () => {
    const batches = recordBatches();
    m.orderBy.mockClear();
    m.getDocs.mockResolvedValue(
      page(
        snap('done', { status: 'done', fireAt: 1, deletedAt: null }),
        snap('pending', { status: 'pending', fireAt: 2, deletedAt: null }),
        snap('missed', { status: 'missed', fireAt: 3, deletedAt: null }),
        snap('tombstone', { status: 'pending', fireAt: 4, deletedAt: 5 }),
      ),
    );

    expect(await createFirestoreRemoteStore().pruneHistory('u1', 1_000)).toBe(3);

    const [q] = m.getDocs.mock.calls[0] as [{ source: { path: string } }];
    expect(q.source.path).toBe('users/u1/occurrences');
    expect(m.where).toHaveBeenCalledWith('fireAt', '<', 1_000);
    expect(m.where).toHaveBeenCalledTimes(1);
    expect(m.orderBy).toHaveBeenCalledWith('fireAt');
    expect(m.limit).toHaveBeenCalledWith(PUSH_BATCH_SIZE);
    expect(batches).toHaveLength(1);
    expect(batches[0].delete.mock.calls.map(([ref]) => ref.path)).toEqual([
      'users/u1/occurrences/done',
      'users/u1/occurrences/missed',
      'users/u1/occurrences/tombstone',
    ]);
  });

  it('commits nothing when nothing is prunable', async () => {
    const batches = recordBatches();
    m.getDocs.mockResolvedValue(page(snap('pending', { status: 'pending', fireAt: 2 })));
    expect(await createFirestoreRemoteStore().pruneHistory('u1', 1_000)).toBe(0);
    expect(batches).toHaveLength(0);
  });

  it('rejects when the query hangs past the timeout', async () => {
    jest.useFakeTimers();
    try {
      m.getDocs.mockImplementation(() => new Promise(() => undefined));
      const p = createFirestoreRemoteStore().pruneHistory('u1', 1_000);
      const assertion = expect(p).rejects.toThrow(/timed out/i);
      await jest.advanceTimersByTimeAsync(REMOTE_TIMEOUT_MS);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('pull', () => {
  it('maps docs through the codecs, counts malformed docs as skipped and returns the max syncedAt', async () => {
    const r = makeReminder({ id: 'r1' });
    const o = makeOccurrence({ id: 'o1', reminderId: 'r1' });
    m.getDocs.mockImplementation(async (q: { source: { path: string } }) => {
      if (q.source.path === 'users/u1/reminders') {
        return page(
          snap('r1', { ...toReminderDoc(r), syncedAt: ts(120_000) }),
          snap('bad', { v: 1, title: 42, syncedAt: ts(150_000) }),
        );
      }
      if (q.source.path !== 'users/u1/occurrences') return page();
      return page(snap('o1', { ...toOccurrenceDoc(o), syncedAt: ts(130_000) }));
    });

    const result = await createFirestoreRemoteStore().pull('u1', 100_000, 0);

    expect(result).toEqual({ reminders: [r], occurrences: [o], notes: [], categories: [], cursor: 150_000, notesCursor: 0, skipped: 1 });
    expect(m.where).toHaveBeenCalledWith('syncedAt', '>', ts(100_000 - PULL_OVERLAP_MS));
    expect(m.limit).toHaveBeenCalledWith(PULL_PAGE_SIZE);
  });

  it('never moves the cursor below `since`', async () => {
    m.getDocs.mockResolvedValue(page(snap('r1', { ...toReminderDoc(makeReminder({ id: 'r1' })), syncedAt: ts(50) })));
    const result = await createFirestoreRemoteStore().pull('u1', 100, 0);
    expect(result.cursor).toBe(100);
  });

  it('keeps `since` as the cursor when nothing is returned', async () => {
    const result = await createFirestoreRemoteStore().pull('u1', 123, 45);
    expect(result).toEqual({ reminders: [], occurrences: [], notes: [], categories: [], cursor: 123, notesCursor: 45, skipped: 0 });
  });

  it('reads notes and categories from their own cursor', async () => {
    const note = makeNote({ id: 'n1' });
    const category = makeCategory({ id: 'c1' });
    m.getDocs.mockImplementation(async (q: { source: { path: string } }) => {
      if (q.source.path === 'users/u1/notes') return page(snap('n1', { ...toNoteDoc(note), syncedAt: ts(7_000) }));
      if (q.source.path === 'users/u1/noteCategories') return page(snap('c1', { ...toCategoryDoc(category), syncedAt: ts(8_000) }));
      return page();
    });
    const result = await createFirestoreRemoteStore().pull('u1', 900_000, 0);
    expect(result).toMatchObject({ notes: [note], categories: [category], cursor: 900_000, notesCursor: 8_000 });
    expect(m.where).toHaveBeenCalledWith('syncedAt', '>', ts(0));
    expect(m.where).toHaveBeenCalledWith('syncedAt', '>', ts(900_000 - PULL_OVERLAP_MS));
  });

  it('follows pages with startAfter until a short page', async () => {
    const full = Array.from({ length: PULL_PAGE_SIZE }, (_, i) =>
      snap(`r${i}`, { ...toReminderDoc(makeReminder({ id: `r${i}` })), syncedAt: ts(1_000 + i) }),
    );
    const last = snap('r-last', { ...toReminderDoc(makeReminder({ id: 'r-last' })), syncedAt: ts(99_999) });
    let reminderCalls = 0;
    m.getDocs.mockImplementation(async (q: { source: { path: string } }) => {
      if (q.source.path !== 'users/u1/reminders') return page();
      reminderCalls += 1;
      return reminderCalls === 1 ? page(...full) : page(last);
    });

    const result = await createFirestoreRemoteStore().pull('u1', 0, 0);

    expect(result.reminders).toHaveLength(PULL_PAGE_SIZE + 1);
    expect(result.cursor).toBe(99_999);
    expect(m.startAfter).toHaveBeenCalledWith(full[PULL_PAGE_SIZE - 1]);
  });

  it('rejects when the query hangs past the timeout', async () => {
    jest.useFakeTimers();
    try {
      m.getDocs.mockImplementation(() => new Promise(() => undefined));
      const p = createFirestoreRemoteStore().pull('u1', 0, 0);
      const assertion = expect(p).rejects.toThrow(/timed out/i);
      await jest.advanceTimersByTimeAsync(REMOTE_TIMEOUT_MS);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('timeouts are per request', () => {
  const slow = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 15_000));

  it('a 3-page pull with 15 s per page succeeds', async () => {
    jest.useFakeTimers();
    try {
      const mk = (prefix: string) =>
        Array.from({ length: PULL_PAGE_SIZE }, (_, i) =>
          snap(`${prefix}${i}`, { ...toReminderDoc(makeReminder({ id: `${prefix}${i}` })), syncedAt: ts(1_000 + i) }),
        );
      const pages = [page(...mk('a')), page(...mk('b')), page(snap('c', { ...toReminderDoc(makeReminder({ id: 'c' })), syncedAt: ts(5_000) }))];
      let n = 0;
      m.getDocs.mockImplementation((q: { source: { path: string } }) =>
        q.source.path === 'users/u1/reminders' ? slow(pages[n++]) : slow(page()),
      );
      const p = createFirestoreRemoteStore().pull('u1', 0, 0);
      await jest.advanceTimersByTimeAsync(6 * 15_000);
      await expect(p).resolves.toMatchObject({ skipped: 0 });
      expect((await p).reminders).toHaveLength(2 * PULL_PAGE_SIZE + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a single page hanging past the timeout rejects', async () => {
    jest.useFakeTimers();
    try {
      m.getDocs.mockImplementation(() => new Promise(() => undefined));
      const p = createFirestoreRemoteStore().pull('u1', 0, 0);
      const assertion = expect(p).rejects.toThrow(/timed out/i);
      await jest.advanceTimersByTimeAsync(REMOTE_TIMEOUT_MS + 1);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });

  it('a 450-row push with 15 s per batch succeeds', async () => {
    jest.useFakeTimers();
    try {
      m.writeBatch.mockImplementation(() => ({ set: jest.fn(), delete: jest.fn(), commit: jest.fn(() => slow(undefined)) }));
      const reminders = Array.from({ length: 450 }, (_, i) => makeReminder({ id: `r${i}` }));
      const p = createFirestoreRemoteStore().push('u1', { reminders, occurrences: [], notes: [], categories: [] });
      await jest.advanceTimersByTimeAsync(2 * 15_000);
      await expect(p).resolves.toEqual({ rejected: 0, deferred: [] });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('deleteAll', () => {
  it('deletes every doc in all four collections, page by page', async () => {
    const batches = recordBatches();
    const served: Record<string, number> = {};
    m.getDocs.mockImplementation(async (q: { source: { path: string } }) => {
      const path = q.source.path;
      served[path] = (served[path] ?? 0) + 1;
      return served[path] === 1 ? page(snap('a', {}), snap('b', {})) : page();
    });

    await createFirestoreRemoteStore().deleteAll('u1');

    const deleted = batches.flatMap((b) => b.delete.mock.calls.map(([ref]) => ref.path)).sort();
    expect(deleted).toEqual([
      'users/u1/noteCategories/a',
      'users/u1/noteCategories/b',
      'users/u1/notes/a',
      'users/u1/notes/b',
      'users/u1/occurrences/a',
      'users/u1/occurrences/b',
      'users/u1/reminders/a',
      'users/u1/reminders/b',
    ]);
  });
});
