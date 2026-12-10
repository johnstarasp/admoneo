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

const note = (over: Record<string, unknown> = {}) => ({
  v: 1,
  kind: 'checklist',
  title: 'Shop',
  body: '',
  items: [{ id: 'i1', text: 'Milk', done: false }],
  categoryId: 'default-groceries',
  archived: false,
  pinned: true,
  pinnedPosition: 1.5,
  position: 0.25,
  createdAt: 1,
  updatedAt: 2,
  positionUpdatedAt: 3,
  pinUpdatedAt: 4,
  deletedAt: null,
  syncedAt: serverTimestamp(),
  ...over,
});
const category = (over: Record<string, unknown> = {}) => ({
  v: 1,
  name: null,
  defaultKey: 'work',
  color: 'orange',
  icon: 'briefcase',
  position: 4,
  createdAt: 1,
  updatedAt: 0,
  positionUpdatedAt: 0,
  deletedAt: null,
  syncedAt: serverTimestamp(),
  ...over,
});

describe('notes and categories', () => {
  it('the owner writes, reads and deletes notes and categories', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/notes/n1'), note()));
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/noteCategories/default-work'), category()));
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/noteCategories/c1'), category({ name: 'Trips', defaultKey: null })));
    await assertSucceeds(getDoc(doc(owner(), 'users/u1/notes/n1')));
    await assertSucceeds(owner().collection('users/u1/notes').where('syncedAt', '>', new Date(0)).orderBy('syncedAt').limit(500).get());
    await assertSucceeds(doc(owner(), 'users/u1/notes/n1').delete());
  });

  it('accepts a tombstone without text, an unpinned text note, and a body far past what one can type', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/notes/n1'), note({ title: '', items: [], categoryId: null, deletedAt: 9 })));
    await assertSucceeds(
      setDoc(doc(owner(), 'users/u1/notes/n2'), note({ kind: 'text', items: [], body: 'b'.repeat(250_000), pinned: false, pinnedPosition: null })),
    );
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/notes/n3'), note({ position: 7 })));
  });

  it('denies another user', async () => {
    await assertFails(setDoc(doc(other(), 'users/u1/notes/n1'), note()));
    await assertFails(getDoc(doc(other(), 'users/u1/noteCategories/c1')));
  });

  it.each([
    ["kind 'drawing'", note({ kind: 'drawing' })],
    ['title of 201 chars', note({ title: 't'.repeat(201) })],
    ['body over 300,000 chars', note({ body: 'b'.repeat(300_001) })],
    ['items not a list', note({ items: 'Milk' })],
    ['501 items', note({ items: Array.from({ length: 501 }, (_, i) => ({ id: `i${i}`, text: '', done: false })) })],
    ['non-bool pinned', note({ pinned: 1 })],
    ['non-int order clock', note({ positionUpdatedAt: 1.5 })],
    ['missing pin clock', (() => { const n = note(); delete (n as Record<string, unknown>).pinUpdatedAt; return n; })()],
    ['string position', note({ position: '1' })],
    ['client-supplied syncedAt', note({ syncedAt: new Date(0) })],
  ])('denies a note with %s', async (_name, data) => {
    await assertFails(setDoc(doc(owner(), 'users/u1/notes/n1'), data));
  });

  it.each([
    ['name of 61 chars', category({ name: 'n'.repeat(61) })],
    ["defaultKey 'pets'", category({ defaultKey: 'pets' })],
    ['non-string icon', category({ icon: 3 })],
    ['missing order clock', (() => { const c = category(); delete (c as Record<string, unknown>).positionUpdatedAt; return c; })()],
  ])('denies a category with %s', async (_name, data) => {
    await assertFails(setDoc(doc(owner(), 'users/u1/noteCategories/c1'), data));
  });
});

describe('the reminder note link', () => {
  it('accepts a doc with a link, with an explicit null, and without the field (older apps)', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/reminders/r1'), reminder({ noteId: 'n1' })));
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/reminders/r2'), reminder({ noteId: null })));
    await assertSucceeds(setDoc(doc(owner(), 'users/u1/reminders/r3'), reminder()));
  });

  it.each([
    ['a number', 5],
    ['an empty string', ''],
    ['65 chars', 'x'.repeat(65)],
  ])('denies a link that is %s', async (_name, noteId) => {
    await assertFails(setDoc(doc(owner(), 'users/u1/reminders/r1'), reminder({ noteId })));
  });
});
