import { View } from 'react-native';
import { GestureDetector, type GestureType } from 'react-native-gesture-handler';

import { Icon } from '@/components/Icon';
import { useT } from '@/i18n';

import { DRAG_ICON_SIZE } from '../constants';
import { styles } from './DragHandle.styles';

type DragHandleProps = {
  /** The hold that lifts the row (useHandleDragHold). */
  hold: GestureType;
};

/** The ≡ handle at a reorderable row's end: holding it lifts the row, and the list's pan moves it. */
export const DragHandle = ({ hold }: DragHandleProps) => {
  const t = useT();
  return (
    <GestureDetector gesture={hold}>
      <View testID="drag-handle" accessible accessibilityLabel={t('notes.reorder')} style={styles.handle}>
        <Icon name="drag" size={DRAG_ICON_SIZE} color="textMuted" />
      </View>
    </GestureDetector>
  );
};
