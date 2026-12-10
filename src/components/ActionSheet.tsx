import type { ReactElement } from 'react';
import Animated from 'react-native-reanimated';

import { NO_SCROLL_BARS } from '@/theme';

import { styles } from './ActionSheet.styles';
import { BottomSheetContainer } from './BottomSheetContainer';
import { ACTION_SHEET_MAX_HEIGHT } from './constants';
import type { SheetAction } from './sheet-action';
import { SheetActionRow } from './SheetActionRow';
import { SheetCancelButton } from './SheetCancelButton';

type ActionSheetProps<K extends string> = {
  visible: boolean;
  /** The sheet's; each row is `<testID>-<key>`, Cancel `<testID>-cancel`. */
  testID: string;
  title: string;
  /** The title wraps to this many lines; leave out for no limit. */
  titleLines?: number;
  /** A muted line under the title (what the actions are about). */
  subtitle?: ReactElement | null;
  actions: SheetAction<K>[];
  cancelLabel: string;
  onSelect: (key: K) => void;
  onClose: () => void;
  /** iOS: the sheet has finished sliding away. */
  onDismiss?: () => void;
};

/**
 * A bottom sheet of actions in the app's look: grab handle, title (and subtitle), a divider, one row per action and a
 * full-width Cancel. Drag down, the dimmed area, Back, the VoiceOver escape and Cancel close it.
 */
export const ActionSheet = <K extends string>({
  visible,
  testID,
  title,
  titleLines,
  subtitle,
  actions,
  cancelLabel,
  onSelect,
  onClose,
  onDismiss,
}: ActionSheetProps<K>) => (
  <BottomSheetContainer
    visible={visible}
    testID={testID}
    title={title}
    titleLines={titleLines}
    subtitle={subtitle}
    divided
    footer={<SheetCancelButton testID={`${testID}-cancel`} label={cancelLabel} onPress={onClose} />}
    onClose={onClose}
    onDismiss={onDismiss}
    maxHeight={ACTION_SHEET_MAX_HEIGHT}>
    {(list) => (
      <Animated.ScrollView {...NO_SCROLL_BARS} {...list} testID={`${testID}-list`} style={styles.list} contentContainerStyle={styles.rows}>
        {actions.map((a) => (
          <SheetActionRow
            key={a.key}
            testID={`${testID}-${a.key}`}
            label={a.label}
            icon={a.icon}
            destructive={a.destructive}
            checked={a.checked}
            onPress={() => onSelect(a.key)}
          />
        ))}
      </Animated.ScrollView>
    )}
  </BottomSheetContainer>
);
