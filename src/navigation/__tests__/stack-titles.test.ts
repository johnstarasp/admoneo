import { createInstance, type TFunction } from 'i18next';

import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { backTitle, screenTitle } from '@/navigation/stack-titles';

async function translator(lng: 'en' | 'el'): Promise<TFunction> {
  const i18n = createInstance();
  await i18n.init({ lng, resources: { en: { translation: en }, el: { translation: el } } });
  return i18n.t;
}

const state = {
  routes: [
    { key: 'a', name: 'index' },
    { key: 'b', name: 'history' },
    { key: 'c', name: 'reminder/[id]/index' },
    { key: 'd', name: 'reminder/[id]/edit' },
  ],
};

describe('stack titles', () => {
  it('names every route in the current language', async () => {
    const tEn = await translator('en');
    const tEl = await translator('el');
    expect(screenTitle('index', tEn)).toBe(en.home.title);
    expect(screenTitle('index', tEl)).toBe(el.home.title);
    expect(screenTitle('history', tEl)).toBe(el.screens.history);
    expect(screenTitle('settings', tEl)).toBe(el.screens.settings);
    expect(screenTitle('reminder/new', tEl)).toBe(el.screens.newReminder);
    expect(screenTitle('reminder/[id]/index', tEl)).toBe(el.screens.reminder);
    expect(screenTitle('reminder/[id]/edit', tEl)).toBe(el.screens.editReminder);
    expect(screenTitle('notes', tEl)).toBe(el.screens.notes);
    expect(screenTitle('note/[id]', tEl)).toBe(el.screens.note);
    expect(screenTitle('note/new', tEn)).toBe('New note');
    expect(screenTitle('note/new', tEl)).toBe('Νέα σημείωση');
    expect(screenTitle('categories', tEl)).toBe(el.screens.categories);
    expect(screenTitle('unknown', tEl)).toBeUndefined();
  });

  it('gives each route the title of the route below it as back title', async () => {
    const tEl = await translator('el');
    expect(backTitle(state, 'a', tEl)).toBeUndefined();
    expect(backTitle(state, 'b', tEl)).toBe(el.home.title);
    expect(backTitle(state, 'c', tEl)).toBe(el.screens.history);
    expect(backTitle(state, 'd', tEl)).toBe(el.screens.reminder);
    expect(backTitle(state, 'missing', tEl)).toBeUndefined();
    expect(backTitle(state, 'b', await translator('en'))).toBe(en.home.title);
  });

  it('finds the stack inside the root navigation state', async () => {
    const tEl = await translator('el');
    const root = { routes: [{ key: '__root:0', name: '__root', state }] };
    expect(backTitle(root, 'c', tEl)).toBe(el.screens.history);
    expect(backTitle(root, '__root:0', tEl)).toBeUndefined();
    expect(backTitle(undefined, 'c', tEl)).toBeUndefined();
  });
  it('uses the focused tab title when the screen below is the tabs group', async () => {
    const t = await translator('en');
    const tabs = {
      routes: [
        { key: 'tabs-1', name: '(tabs)', state: { index: 1, routes: [{ key: 'h', name: 'index' }, { key: 'hi', name: 'history' }] } },
        { key: 'rem-1', name: 'reminder/[id]/index' },
      ],
    };
    expect(backTitle(tabs, 'rem-1', t)).toBe(en.screens.history);
  });

  it('falls back to the Home title when the tabs group has no nested state yet', async () => {
    const t = await translator('el');
    const tabs = { routes: [{ key: 'tabs-1', name: '(tabs)' }, { key: 'rem-1', name: 'reminder/[id]/index' }] };
    expect(backTitle(tabs, 'rem-1', t)).toBe(el.home.title);
  });
});
