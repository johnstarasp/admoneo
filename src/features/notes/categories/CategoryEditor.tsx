import type { ReactElement } from 'react';
import { Modal, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconSpec } from '@/components/icons';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { typography, useTheme, NO_SCROLL_BARS } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { CATEGORY_NAME_MAX, LIST_BOTTOM_GAP } from './constants';
import { styles } from './CategoryEditor.styles';
import { ColorSwatch } from './ColorSwatch';
import { EditorButton } from './EditorButton';
import { IconChoice } from './IconChoice';

export type ColorOption = { value: CategoryColor; label: string; selected: boolean };
export type IconOption = { value: string; label: string; spec: IconSpec; selected: boolean };

type CategoryEditorProps = {
  isEditing: boolean;
  name: string;
  nameTaken: boolean;
  canSave: boolean;
  /** The chosen colour, previewed on the icon grid. */
  color: CategoryColor;
  colors: ColorOption[];
  icons: IconOption[];
  onChangeName: (name: string) => void;
  onSelectColor: (value: CategoryColor) => void;
  onSelectIcon: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
  /** Drawn inside the sheet, which is its own iOS presentation: the prompt host for its confirm (Delete category?). */
  prompts?: ReactElement | null;
};

/** The category form as a sheet (iOS page sheet, Android full screen): name, colours, icons, Save / Cancel / Delete. */
export const CategoryEditor = ({
  isEditing,
  name,
  nameTaken,
  canSave,
  color,
  colors: colorOptions,
  icons,
  onChangeName,
  onSelectColor,
  onSelectIcon,
  onSave,
  onCancel,
  onDelete,
  prompts,
}: CategoryEditorProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const ios = Platform.OS === 'ios';
  return (
    <Modal visible animationType="slide" presentationStyle={ios ? 'pageSheet' : undefined} onRequestClose={onCancel}>
      <View testID="category-editor" style={[styles.fill, { backgroundColor: colors.background, paddingTop: ios ? 0 : insets.top }]}>
        <View style={styles.header}>
          <Text variant="headline" accessibilityRole="header">
            {t(isEditing ? 'categories.editCategory' : 'categories.newCategory')}
          </Text>
        </View>
        <ScrollView {...NO_SCROLL_BARS}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + LIST_BOTTOM_GAP }]}>
          <Text variant="callout" color="textMuted">
            {t('categories.name')}
          </Text>
          <TextInput
            value={name}
            onChangeText={onChangeName}
            placeholder={t('categories.namePlaceholder')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('categories.name')}
            maxLength={CATEGORY_NAME_MAX}
            returnKeyType="done"
            maxFontSizeMultiplier={TEXT_SCALE_CAPS.body}
            style={[typography.body, styles.input, { color: colors.text, backgroundColor: colors.card }]}
          />
          {nameTaken ? (
            <Text variant="callout" color="overdue" accessibilityLiveRegion="polite">
              {t('categories.nameTaken')}
            </Text>
          ) : null}
          <Text variant="callout" color="textMuted">
            {t('categories.color')}
          </Text>
          <View testID="color-group" accessibilityRole="radiogroup" style={styles.grid}>
            {colorOptions.map((o) => (
              <ColorSwatch key={o.value} value={o.value} label={o.label} selected={o.selected} onSelect={onSelectColor} />
            ))}
          </View>
          <Text variant="callout" color="textMuted">
            {t('categories.icon')}
          </Text>
          <View testID="icon-group" accessibilityRole="radiogroup" style={styles.grid}>
            {icons.map((o) => (
              <IconChoice
                key={o.value}
                value={o.value}
                label={o.label}
                spec={o.spec}
                color={color}
                selected={o.selected}
                onSelect={onSelectIcon}
              />
            ))}
          </View>
          <View style={styles.actions}>
            <EditorButton label={t('actions.save')} variant="primary" disabled={!canSave} onPress={onSave} />
            <EditorButton label={t('actions.cancel')} variant="secondary" onPress={onCancel} />
            {isEditing ? <EditorButton label={t('actions.delete')} variant="destructive" onPress={onDelete} /> : null}
          </View>
        </ScrollView>
      </View>
      {prompts}
    </Modal>
  );
};
