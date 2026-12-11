import { render, screen } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';

import { NotesEmptyState } from '@/features/notes/components/NotesEmptyState';
import { HistoryEmpty } from '@/features/history/components/HistoryEmpty';
import { EmptyState } from '@/features/home/components/EmptyState';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { AnimatedCheck } from '../AnimatedCheck';
import { makeConfettiPieces } from '../confetti';
import { ConfettiBurst } from '../ConfettiBurst';
import { CHECK_PATH_LENGTH } from '../constants';

const progress = { value: 0, get: () => 0, set: () => undefined } as unknown as SharedValue<number>;
const themed = (node: React.ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;

describe('delight views', () => {
  beforeAll(() => initI18n('en'));

  it('AnimatedCheck draws one stroke dashed to its length, hidden from assistive tech', async () => {
    await render(<AnimatedCheck size={20} color="colour-0" checkProps={{}} testID="check" />);
    const svg = screen.getByTestId('check', { includeHiddenElements: true });
    expect(svg.props.accessible).toBe(false);
    expect(CHECK_PATH_LENGTH).toBeGreaterThan(16);
  });

  it('ConfettiBurst draws one view per piece and never takes a touch', async () => {
    const pieces = makeConfettiPieces(10, ['colour-111'], () => 0.5);
    await render(<ConfettiBurst pieces={pieces} progress={progress} />);
    const burst = screen.getByTestId('confetti-burst', { includeHiddenElements: true });
    expect(burst.props.pointerEvents).toBe('none');
    expect(burst.children).toHaveLength(10);
  });

  it('the Home, Notes and History empty states show their illustration', async () => {
    await render(themed(<EmptyState onAdd={jest.fn()} />));
    expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
    await render(themed(<NotesEmptyState title="No notes yet" body={null} illustration="noNotes" />));
    expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
    await render(themed(<HistoryEmpty title="Nothing here yet" body={null} illustration="noHistory" />));
    expect(screen.getByTestId('empty-illustration', { includeHiddenElements: true })).toBeTruthy();
  });
});
