/**
 * Jest stand-in for ReanimatedSwipeable (its gesture needs native code): renders the row, both action sides, and
 * stand-ins for a swipe to the right that opens the left actions (`swipe-right`) and one to the left that opens the
 * right actions (`swipe-left`); both start the drag first (`onSwipeableOpenStartDrag`).
 * Use: jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => jest.requireActual('@test/support/swipeable-mock')).
 */
import { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

type SwipeableProps = {
  children?: ReactNode;
  renderLeftActions?: () => ReactNode;
  renderRightActions?: () => ReactNode;
  onSwipeableOpenStartDrag?: (direction: string) => void;
  onSwipeableWillOpen?: (direction: string) => void;
  onSwipeableOpen?: (direction: string) => void;
  /** Shown as the stand-in's accessibilityHint (JSON), so a test can read it. */
  hitSlop?: unknown;
};

export const swipeMethods = { close: jest.fn(), openLeft: jest.fn(), openRight: jest.fn(), reset: jest.fn() };

const Swipeable = forwardRef<unknown, SwipeableProps>(
  (
    { children, renderLeftActions, renderRightActions, onSwipeableOpenStartDrag, onSwipeableWillOpen, onSwipeableOpen, hitSlop },
    ref,
  ) => {
    useImperativeHandle(ref, () => swipeMethods);
    return (
      <View testID="swipeable" accessibilityHint={JSON.stringify(hitSlop ?? null)}>
        {children}
        {renderLeftActions ? <View testID="swipe-left-actions">{renderLeftActions()}</View> : null}
        {renderRightActions?.()}
        <Pressable
          testID="swipe-right"
          onPress={() => {
            onSwipeableOpenStartDrag?.('right');
            onSwipeableWillOpen?.('right');
            onSwipeableOpen?.('right');
          }}
        />
        <Pressable
          testID="swipe-left"
          onPress={() => {
            onSwipeableOpenStartDrag?.('left');
            onSwipeableWillOpen?.('left');
            onSwipeableOpen?.('left');
          }}
        />
      </View>
    );
  },
);
Swipeable.displayName = 'Swipeable';

export default Swipeable;
export const SwipeDirection = { LEFT: 'left', RIGHT: 'right' };
