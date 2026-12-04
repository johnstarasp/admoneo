import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestContext, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

// rules-unit-testing hands out compat Firestore instances, so the tests use the compat API.
type Db = ReturnType<RulesTestContext['firestore']>;
firebase.firestore.setLogLevel('silent');
const serverTimestamp = () => firebase.firestore.FieldValue.serverTimestamp();
const doc = (db: Db, path: string) => db.doc(path);
const setDoc = (ref: ReturnType<typeof doc>, data: Record<string, unknown>) => ref.set(data);
const getDoc = (ref: ReturnType<typeof doc>) => ref.get();

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-reminderapp',
    firestore: { rules: readFileSync(join(__dirname, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const reminder = (over: Record<string, unknown> = {}) => ({
  v: 1,
  title: 'Pay rent',
  note: null,
  alertMode: 'both',
  schedule: { type: 'repeat', rule: { kind: 'monthly', dayOfMonth: 1, time: { hour: 9, minute: 0 } }, startsAt: 1 },
  snoozeMinutes: 10,
  status: 'active',
  createdAt: 1,
  updatedAt: 2,
  deletedAt: null,
  syncedAt: serverTimestamp(),
  ...over,
});
const occurrence = (over: Record<string, unknown> = {}) => ({
  v: 1,
  reminderId: 'r1',
  scheduledAt: 1,
  fireAt: 1,
  status: 'pending',
  snoozeCount: 0,
  completedAt: null,
  updatedAt: 2,
  deletedAt: null,
  plannedTz: 'Europe/Athens',
  syncedAt: serverTimestamp(),
  ...over,
});

const owner = () => env.authenticatedContext('u1').firestore();
const other = () => env.authenticatedContext('u2').firestore();
const anon = () => env.unauthenticatedContext().firestore();
const seed = () =>
  env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users/u1/reminders/r1'), reminder());
  });

describe('owner', () => {
  it('writes and reads own reminder and occurrence', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/reminders/r1'), reminder()));
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/occurrences/o1'), occurrence()));
    await assertSucceeds(getDoc(doc(owner(), 'users/u1/reminders/r1')));
  });

  it('writes a tombstone and a note up to 1000 chars', async () => {
    await assertSucceeds(
      setDoc(doc(owner(), 'users/u1/reminders/r1'), reminder({ deletedAt: 5, note: 'n'.repeat(1000) })),
    );
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/occurrences/o1'), occurrence({ deletedAt: 5, status: 'skipped' })));
  });

  it('queries own occurrences by fireAt alone and deletes them (remote history pruning)', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/occurrences/o1'), occurrence({ status: 'done', fireAt: 1 })));
    const snap = await assertSucceeds(owner().collection('users/u1/occurrences').where('fireAt', '<', 10).orderBy('fireAt').limit(400).get());
    expect(snap.docs.map((d) => d.id)).toEqual(['o1']);
    await assertSucceeds(doc(owner(), 'users/u1/occurrences/o1').delete());
  });

  it('accepts a 200-char title', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/reminders/r1'), reminder({ title: 't'.repeat(200) })));
  });
});

describe('everyone else', () => {
  it('denies another user read and write', async () => {
    await seed();
    await assertFails(getDoc(doc(other(), 'users/u1/reminders/r1')));
    await assertFails(setDoc(doc(other(), 'users/u1/reminders/r1'), reminder()));
  });

  it('denies another user delete and collection list', async () => {
    await seed();
    await assertFails(doc(other(), 'users/u1/reminders/r1').delete());
    await assertFails(other().collection('users/u1/reminders').get());
  });

  it('denies unauthenticated read and write', async () => {
    await seed();
    await assertFails(getDoc(doc(anon(), 'users/u1/reminders/r1')));
    await assertFails(setDoc(doc(anon(), 'users/u1/reminders/r1'), reminder()));
  });
});

describe('write validation', () => {
  it.each([
    ['title of 201 chars', reminder({ title: 't'.repeat(201) })],
    ['non-string title', reminder({ title: 7 })],
    ['note over 1000 chars', reminder({ note: 'n'.repeat(1001) })],
    ["alertMode 'loud'", reminder({ alertMode: 'loud' })],
    ['non-int updatedAt', reminder({ updatedAt: 'now' })],
    ['non-int v', reminder({ v: '1' })],
    ['client-supplied syncedAt', reminder({ syncedAt: new Date(0) })],
    ['missing syncedAt', (() => { const r = reminder(); delete (r as Record<string, unknown>).syncedAt; return r; })()],
  ])('denies a reminder with %s', async (_name, data) => {
    await assertFails(setDoc(doc(owner(), 'users/u1/reminders/r1'), data));
  });

  it.each([
    ["status 'lost'", occurrence({ status: 'lost' })],
    ['missing syncedAt', (() => { const o = occurrence(); delete (o as Record<string, unknown>).syncedAt; return o; })()],
    ['non-int updatedAt', occurrence({ updatedAt: 1.5 })],
  ])('denies an occurrence with %s', async (_name, data) => {
    await assertFails(setDoc(doc(owner(), 'users/u1/occurrences/o1'), data));
  });

  it('denies any other top-level collection and unknown subcollections', async () => {
    await assertFails(setDoc(doc(owner(), 'other/x'), { a: 1 }));
    await assertFails(getDoc(doc(owner(), 'other/x')));
    await assertFails(setDoc(doc(owner(), 'users/u1/secrets/x'), reminder()));
    await assertFails(setDoc(doc(owner(), 'users/u1'), { a: 1 }));
  });
});
