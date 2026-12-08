import { View } from 'react-native';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { TOP_ACTION_SCALE_CAP } from '../constants';
import type { HeaderSave } from '../edit-types';
import { styles } from '../EditReminderScreen.styles';

type TopBarProps = {
  title: string;
  onCancel: () => void;
  /** Large text only: Add / Save moves up here so the form gets the room the footer took. */
  save?: HeaderSave;
};

/** Cancel + title; at large text sizes Cancel and Add / Save get their own row above the title. */
export const TopBar = ({ title, onCancel, save }: TopBarProps) => {
  const t = useT();
  const { isLarge } = useTextScale();
  if (isLarge) {
    // Cancel / Add on their own row, the title on its own line: nothing wraps mid-word or truncates.
    return (
      <View testID="edit-top-bar" style={styles.topBarLarge}>
        <View testID="edit-top-actions" style={styles.topActions}>
          <Pressable onPress={onCancel} accessibilityLabel={t('actions.cancel')} style={styles.topAction}>
            <Text variant="headline" numberOfLines={1} maxFontSizeMultiplier={TOP_ACTION_SCALE_CAP}>
              {t('actions.cancel')}
            </Text>
          </Pressable>
          {save ? (
            <Pressable
              testID="edit-top-save"
              onPress={save.onPress}
              disabled={save.disabled}
              accessibilityLabel={save.a11yLabel}
              accessibilityState={{ disabled: save.disabled }}
              style={[styles.topAction, styles.topActionEnd, save.disabled && styles.dimmed]}>
              <Text variant="headline" color="tint" numberOfLines={1} maxFontSizeMultiplier={TOP_ACTION_SCALE_CAP}>
                {save.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      </View>
    );
  }
  return (
    <View testID="edit-top-bar" style={styles.topBar}>
      <Pressable onPress={onCancel} accessibilityLabel={t('actions.cancel')} style={styles.topSide}>
        <Text variant="headline">{t('actions.cancel')}</Text>
      </Pressable>
      <Text variant="headline" accessibilityRole="header" numberOfLines={2} style={styles.topTitle}>
        {title}
      </Text>
      <View style={styles.topSide} />
    </View>
  );
};
