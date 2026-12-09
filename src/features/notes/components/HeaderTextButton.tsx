import { memo } from 'react';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';

import { HEADER_TEXT_MAX_FONT_SCALE } from '../constants';
import { styles } from './HeaderTextButton.styles';

type HeaderTextButtonProps = {
  label: string;
  onPress: () => void;
  /** Dimmed and not pressable. */
  disabled?: boolean;
  /** Save is the tint colour and bold; Cancel is plain text. */
  emphasis?: boolean;
};

/** A word in the editor's header: Cancel on the left or Save on the right of a new note. */
export const HeaderTextButton = memo(({ label, onPress, disabled = false, emphasis = false }: HeaderTextButtonProps) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityLabel={label}
    accessibilityState={{ disabled }}
    style={[styles.button, disabled ? styles.disabled : null]}>
    <Text
      variant={emphasis ? 'headline' : 'body'}
      color="tint"
      numberOfLines={1}
      maxFontSizeMultiplier={HEADER_TEXT_MAX_FONT_SCALE}>
      {label}
    </Text>
  </Pressable>
));
HeaderTextButton.displayName = 'HeaderTextButton';
