import { listBottomPadding } from '@/components/list-bottom-padding';
import { space } from '@/theme';

describe('listBottomPadding', () => {
  it('on iOS adds only the gap: the automatic content inset already clears the tab bar and home indicator', () => {
    expect(listBottomPadding('ios', 83)).toBe(space.xl);
  });

  it('elsewhere adds the bottom safe-area inset too (no automatic inset on Android)', () => {
    expect(listBottomPadding('android', 24)).toBe(24 + space.xl);
  });
});
