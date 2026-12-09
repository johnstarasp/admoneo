import { createInstance, type TFunction } from 'i18next';
import { Alert } from 'react-native';

import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';

import { confirmDiscardNewNote } from '../note-actions';

const translator = async (lng: 'en' | 'el'): Promise<TFunction> => {
  const i18n = createInstance();
  await i18n.init({ lng, resources: { en: { translation: en }, el: { translation: el } } });
  return i18n.t;
};

describe('confirmDiscardNewNote', () => {
  beforeEach(() => jest.spyOn(Alert, 'alert').mockImplementation(() => undefined));

  it.each([
    ['en', 'Discard this note?', 'Keep editing', 'Discard'],
    ['el', 'Να απορριφθεί η σημείωση;', 'Συνέχεια επεξεργασίας', 'Απόρριψη'],
  ] as const)('asks in %s, with Keep editing / Discard; only Discard discards', async (lng, title, keep, discard) => {
    const onDiscard = jest.fn();
    confirmDiscardNewNote(await translator(lng), onDiscard);
    const [shownTitle, message, buttons] = jest.mocked(Alert.alert).mock.calls.at(-1)!;
    expect(shownTitle).toBe(title);
    expect(message).toBeUndefined();
    expect(buttons?.map((b) => [b.text, b.style])).toEqual([
      [keep, 'cancel'],
      [discard, 'destructive'],
    ]);
    expect(onDiscard).not.toHaveBeenCalled();
    buttons?.[1].onPress?.();
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
