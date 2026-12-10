import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useT } from '@/i18n';
import { scaledSize, useTextScale } from '@/theme/useTextScale';

import { HEADER_TEXT_MAX_FONT_SCALE, MORE_ICON_SIZE } from '../constants';
import { styles } from './NoteMoreButton.styles';

/** The header's More (⋯) while the keyboard is down: opens the note's More sheet (convert text ↔ checklist). */
export const NoteMoreButton = ({ onPress }: { onPress: () => void }) => {
  const t = useT();
  const { fontScale } = useTextScale();
  // Grows no more than the header's words (Cancel, Save), so it fits the header's glass pill at large text.
  const size = scaledSize(MORE_ICON_SIZE, fontScale, HEADER_TEXT_MAX_FONT_SCALE);
  return (
    <Pressable onPress={onPress} accessibilityLabel={t('notes.moreActions')} style={styles.button}>
      <Icon name="more" size={size} fixedSize color="tint" />
    </Pressable>
  );
};
