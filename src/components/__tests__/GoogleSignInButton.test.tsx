import { signInButtonHeight } from '../sign-in-button-height';

describe('signInButtonHeight', () => {
  it('is 44 pt at the default text size and grows up to 1.6× with it', () => {
    expect(signInButtonHeight(0.85)).toBe(44);
    expect(signInButtonHeight(1)).toBe(44);
    expect(signInButtonHeight(1.3)).toBe(57);
    expect(signInButtonHeight(3.1)).toBe(70);
  });
});
