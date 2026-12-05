import { Alert, Platform, type AlertButton } from 'react-native';

import { initI18n, setLanguage } from '@/i18n';

import { showAlert } from '../native-alert';

const buttons: AlertButton[] = [
  { text: 'Συνέχεια επεξεργασίας', style: 'cancel' },
  { text: 'Απόρριψη', style: 'destructive', onPress: jest.fn() },
];

function shownButtons(alert: jest.SpyInstance): AlertButton[] {
  return (alert.mock.calls[0] as [string, string | undefined, AlertButton[]])[2];
}

describe('showAlert', () => {
  const os = Platform.OS;
  beforeAll(() => initI18n('el'));
  afterEach(() => {
    Platform.OS = os;
    jest.restoreAllMocks();
  });
  afterAll(() => setLanguage('en'));

  it('on Android in Greek hands the all-caps buttons their labels already in capitals, without tonos', () => {
    Platform.OS = 'android';
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    showAlert('Απόρριψη αλλαγών;', 'Οι αλλαγές σου δεν θα αποθηκευτούν.', buttons);
    expect(alert).toHaveBeenCalledWith('Απόρριψη αλλαγών;', 'Οι αλλαγές σου δεν θα αποθηκευτούν.', expect.any(Array));
    const shown = shownButtons(alert);
    expect(shown.map((b) => b.text)).toEqual(['ΣΥΝΕΧΕΙΑ ΕΠΕΞΕΡΓΑΣΙΑΣ', 'ΑΠΟΡΡΙΨΗ']);
    expect(shown[1].style).toBe('destructive');
    expect(shown[1].onPress).toBe(buttons[1].onPress);
  });

  it('on iOS keeps the labels as written', () => {
    Platform.OS = 'ios';
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    showAlert('Απόρριψη αλλαγών;', undefined, buttons);
    expect(shownButtons(alert).map((b) => b.text)).toEqual(['Συνέχεια επεξεργασίας', 'Απόρριψη']);
  });

  it('on Android in English keeps the labels as written (the platform caps them)', () => {
    Platform.OS = 'android';
    setLanguage('en');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    showAlert('Discard changes?', undefined, [{ text: 'Discard' }]);
    expect(shownButtons(alert).map((b) => b.text)).toEqual(['Discard']);
    setLanguage('el');
  });
});
