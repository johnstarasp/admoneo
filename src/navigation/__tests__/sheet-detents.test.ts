import { sheetOptionsFor } from '@/navigation/sheet-detents';

describe('Add / Edit presentation', () => {
  it('iOS: a form sheet at 3/4 with a pull to full height at the default text size', () => {
    expect(sheetOptionsFor('ios', false)).toMatchObject({
      presentation: 'formSheet',
      sheetAllowedDetents: [0.75, 1],
      sheetGrabberVisible: true,
      headerShown: false,
    });
  });

  it('iOS: full height when the text is large', () => {
    expect(sheetOptionsFor('ios', true)).toMatchObject({ presentation: 'formSheet', sheetAllowedDetents: [1] });
  });

  it.each([false, true])('Android: a full-screen modal with no sheet or grabber to drag away (large: %s)', (isLarge) => {
    const o = sheetOptionsFor('android', isLarge);
    expect(o).toEqual({ presentation: 'modal', headerShown: false });
  });
});
