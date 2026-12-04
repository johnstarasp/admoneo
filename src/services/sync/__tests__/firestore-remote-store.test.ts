import * as fs from '@react-native-firebase/firestore';

import { toOccurrenceDoc, toReminderDoc } from '@/domain/sync-docs';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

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
  it('commits 450 rows as two batches (400 + 50) at users/{uid}/{collection}/{id} with serverTimestamp', async () => {
    const batches = recordBatches();
    const reminders = Array.from({ length: 300 }, (_, i) => makeReminder({ id: `r${i}` }));
    const occurrences = Array.from({ length: 150 }, (_, i) => makeOccurrence({ id: `o${i}`, reminderId: 'r0' }));

    await createFirestoreRemoteStore().push('u1', { reminders, occurrences });

    expect(batches).toHaveLength(2);
    expect(batches.map((b) => b.set.mock.calls.length)).toEqual([PUSH_BATCH_SIZE, 50]);
    batches.forEach((b) => expect(b.commit).toHaveBeenCalledTimes(1));
    const sentinel = m.serverTimestamp();
    const [ref, data] = batches[0].set.mock.calls[0];
    expect(ref).toEqual({ path: 'users/u1/reminders/r0' });
    expect(data).toEqual({ ...toReminderDoc(reminders[0]), syncedAt: sentinel });
    const [oref, odata] = batches[1].set.mock.calls[49];
    expect(oref).toEqual({ path: 'users/u1/occurrences/o149' });
    expect(odata).toEqual({ ...toOccurrenceDoc(occurrences[149]), syncedAt: sentinel });
  });

  it('writes nothing for empty changes', async () => {
    const batches = recordBatches();
    await createFirestoreRemoteStore().push('u1', { reminders: [], occurrences: [] });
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
      const p = createFirestoreRemoteStore().push('u1', { reminders: [makeReminder()], occurrences: [] });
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
      return page(snap('o1', { ...toOccurrenceDoc(o), syncedAt: ts(130_000) }));
    });

    const result = await createFirestoreRemoteStore().pull('u1', 100_000);

    expect(result).toEqual({ reminders: [r], occurrences: [o], cursor: 150_000, skipped: 1 });
    expect(m.where).toHaveBeenCalledWith('syncedAt', '>', ts(100_000 - PULL_OVERLAP_MS));
    expect(m.limit).toHaveBeenCalledWith(PULL_PAGE_SIZE);
  });

  it('never moves the cursor below `since`', async () => {
    m.getDocs.mockResolvedValue(page(snap('r1', { ...toReminderDoc(makeReminder({ id: 'r1' })), syncedAt: ts(50) })));
    const result = await createFirestoreRemoteStore().pull('u1', 100);
    expect(result.cursor).toBe(100);
  });

  it('keeps `since` as the cursor when nothing is returned', async () => {
    const result = await createFirestoreRemoteStore().pull('u1', 123);
    expect(result).toEqual({ reminders: [], occurrences: [], cursor: 123, skipped: 0 });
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

    const result = await createFirestoreRemoteStore().pull('u1', 0);

    expect(result.reminders).toHaveLength(PULL_PAGE_SIZE + 1);
    expect(result.cursor).toBe(99_999);
    expect(m.startAfter).toHaveBeenCalledWith(full[PULL_PAGE_SIZE - 1]);
  });

  it('rejects when the query hangs past the timeout', async () => {
    jest.useFakeTimers();
    try {
      m.getDocs.mockImplementation(() => new Promise(() => undefined));
      const p = createFirestoreRemoteStore().pull('u1', 0);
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
      const p = createFirestoreRemoteStore().pull('u1', 0);
      await jest.advanceTimersByTimeAsync(4 * 15_000);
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
      const p = createFirestoreRemoteStore().pull('u1', 0);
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
      const p = createFirestoreRemoteStore().push('u1', { reminders, occurrences: [] });
      await jest.advanceTimersByTimeAsync(2 * 15_000);
      await expect(p).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('deleteAll', () => {
  it('deletes every doc in both collections, page by page', async () => {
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
      'users/u1/occurrences/a',
      'users/u1/occurrences/b',
      'users/u1/reminders/a',
      'users/u1/reminders/b',
    ]);
  });
});
