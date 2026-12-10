import { memo } from 'react';
import { Platform } from 'react-native';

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
  /** Sits before the header title (Cancel). Android puts the title right after it, so it keeps a gap there. */
  leading?: boolean;
};

/** A word in the editor's header: Cancel on the left or Save on the right of a new note. */
export const HeaderTextButton = memo(
  ({ label, onPress, disabled = false, emphasis = false, leading = false }: HeaderTextButtonProps) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[
        styles.button,
        Platform.OS === 'ios' ? styles.ios : null,
        leading && Platform.OS === 'android' ? styles.leadingAndroid : null,
        disabled ? styles.disabled : null,
      ]}>
      <Text
        variant={emphasis ? 'headline' : 'body'}
        color="tint"
        numberOfLines={1}
        maxFontSizeMultiplier={HEADER_TEXT_MAX_FONT_SCALE}>
        {label}
      </Text>
    </Pressable>
  ),
);
HeaderTextButton.displayName = 'HeaderTextButton';
