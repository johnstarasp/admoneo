import { render, screen } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';

import { makeConfettiPieces } from '@/components/delight/confetti';
import { ThemeProvider } from '@/theme';

import { AllClearCelebration } from '../components/AllClearCelebration';

const pieces = makeConfettiPieces(12, ['colour-111111', 'colour-222222'], () => 0.5);
const props = { badgeStyle: {}, checkProps: {}, pieces, progress: { value: 0, get: () => 0, set: () => undefined } as unknown as SharedValue<number> };
const renderView = (visible: boolean, showConfetti: boolean) =>
  render(
    <ThemeProvider preference="light">
      <AllClearCelebration visible={visible} showConfetti={showConfetti} {...props} />
    </ThemeProvider>,
  );

describe('AllClearCelebration', () => {
  it('draws nothing when not visible', async () => {
    await renderView(false, true);
    expect(screen.queryByTestId('all-clear-celebration', { includeHiddenElements: true })).toBeNull();
  });

  it('never takes a touch, and bursts confetti when asked', async () => {
    await renderView(true, true);
    const overlay = screen.getByTestId('all-clear-celebration', { includeHiddenElements: true });
    expect(overlay.props.pointerEvents).toBe('none');
    expect(screen.getByTestId('confetti-burst', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows only the badge without confetti (Reduce Motion)', async () => {
    await renderView(true, false);
    expect(screen.queryByTestId('confetti-burst', { includeHiddenElements: true })).toBeNull();
  });
});
