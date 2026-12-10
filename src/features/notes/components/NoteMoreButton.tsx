import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useT } from '@/i18n';

import { MORE_ICON_SIZE } from '../constants';
import { styles } from './NoteMoreButton.styles';

/** The header's More (⋯) while the keyboard is down: opens the note's More sheet (convert text ↔ checklist). */
export const NoteMoreButton = ({ onPress }: { onPress: () => void }) => {
  const t = useT();
  return (
    <Pressable onPress={onPress} accessibilityLabel={t('notes.moreActions')} style={styles.button}>
      <Icon name="more" size={MORE_ICON_SIZE} color="tint" />
    </Pressable>
  );
};
