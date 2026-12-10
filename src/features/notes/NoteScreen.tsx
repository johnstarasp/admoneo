import type { ComponentRef, ReactElement, RefObject } from 'react';
import { TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import type { NoteCategory } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme, NO_SCROLL_BARS } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { ChecklistScrollView } from './checklist-scroll-view';
import { CategoryPickerContainer } from './components/CategoryPickerContainer';
import { NoteActions } from './components/NoteActions';
import { NoteHeader } from './components/NoteHeader';
import { NoteMoreSheet, type NoteMoreSheetProps } from './components/NoteMoreSheet';
import { NOTE_BODY_MAX_LENGTH, NOTE_KEYBOARD_OFFSET, NOTE_TITLE_MAX_LENGTH } from './constants';
import { styles } from './NoteScreen.styles';

type NoteScreenProps = {
  title: string;
  body: string;
  titleRef: RefObject<ComponentRef<typeof TextInput> | null>;
  bodyRef: RefObject<ComponentRef<typeof TextInput> | null>;
  /** The title's short success pulse when the last open checklist item is ticked. */
  titleStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** Return on the title: moves on to the body. */
  onSubmitTitle: () => void;
  onChangeTitle: (title: string) => void;
  onChangeBody: (body: string) => void;
  /**
   * The header: Done or More for a stored note, Cancel / More / Save for a new one. The handlers should be
   * stable, so typing does not reset the header.
   */
  headerAction: 'done' | 'more' | 'save';
  onDone: () => void;
  /** A new note: leave without saving (asks first when something was typed). */
  onCancel: () => void;
  /** A new note: store it and close. */
  onSave: () => void;
  /** A new note has something in it: Save is enabled. */
  canSave: boolean;
  /** Pin / Make reminder / Archive / Delete along the bottom; a new note has none until saved. */
  showActions: boolean;
  /** More: opens the note's More sheet (convert text ↔ checklist). */
  onMore: () => void;
  moreSheet: NoteMoreSheetProps;
  /** A checklist note's items editor, shown instead of the body; null for a text note. */
  checklist: ReactElement | null;
  /** False while a convert runs: the body is read-only. */
  bodyEditable: boolean;
  categories: NoteCategory[];
  category: NoteCategory | null;
  onChangeCategory: (id: string | null) => void;
  pinned: boolean;
  archived: boolean;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onMakeReminder: () => void;
  /** The note's Reminders section (reminders made from it), below the body; null for none. */
  reminders: ReactElement | null;
};

/**
 * The note editor: title, category line, the body (text or checklist) and the reminders made from the note,
 * with Pin / Make reminder / Archive / Delete along the bottom (once the note is stored).
 */
export const NoteScreen = ({
  title,
  body,
  titleRef,
  bodyRef,
  titleStyle,
  onSubmitTitle,
  onChangeTitle,
  onChangeBody,
  headerAction,
  onDone,
  onCancel,
  onSave,
  canSave,
  showActions,
  onMore,
  moreSheet,
  checklist,
  bodyEditable,
  categories,
  category,
  onChangeCategory,
  pinned,
  archived,
  onTogglePin,
  onToggleArchive,
  onDelete,
  onMakeReminder,
  reminders,
}: NoteScreenProps) => {
  const t = useT();
  const { colors, typography } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <NoteHeader
        action={headerAction}
        onDone={onDone}
        onMore={onMore}
        onCancel={onCancel}
        onSave={onSave}
        canSave={canSave}
      />
      <KeyboardAwareScrollView {...NO_SCROLL_BARS}
        testID="note-scroll"
        // A checklist's reorderable list needs this scroll container around it. Always the same one: the keyboard
        // controller tracks the first scroll view it sees, so it must never be swapped on a convert.
        ScrollViewComponent={ChecklistScrollView}
        style={styles.fill}
        contentContainerStyle={styles.content}
        bottomOffset={NOTE_KEYBOARD_OFFSET}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <Animated.View style={titleStyle}>
          <TextInput
            ref={titleRef}
            value={title}
            onChangeText={onChangeTitle}
            placeholder={t('notes.titlePlaceholder')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('notes.titlePlaceholder')}
            maxLength={NOTE_TITLE_MAX_LENGTH}
            maxFontSizeMultiplier={TEXT_SCALE_CAPS.headline}
            // Wraps, so a long title shows in full at large text; Return still moves on (no new line).
            multiline
            scrollEnabled={false}
            returnKeyType="next"
            submitBehavior="submit" // keep the keyboard up while focus moves to the body or the first item
            onSubmitEditing={onSubmitTitle}
            style={[typography.headline, styles.input, { color: colors.text }]}
          />
        </Animated.View>
        <CategoryPickerContainer categories={categories} category={category} onChange={onChangeCategory} />
        {checklist ?? (
          <TextInput
            ref={bodyRef}
            value={body}
            editable={bodyEditable}
            onChangeText={onChangeBody}
            placeholder={t('notes.bodyPlaceholder')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('notes.bodyPlaceholder')}
            multiline
            scrollEnabled={false}
            maxLength={NOTE_BODY_MAX_LENGTH}
            maxFontSizeMultiplier={TEXT_SCALE_CAPS.body}
            style={[typography.body, styles.input, styles.body, { color: colors.text }]}
          />
        )}
        {reminders}
      </KeyboardAwareScrollView>
      {showActions ? (
        <NoteActions
          pinned={pinned}
          archived={archived}
          onTogglePin={onTogglePin}
          onToggleArchive={onToggleArchive}
          onDelete={onDelete}
          onMakeReminder={onMakeReminder}
        />
      ) : null}
      <NoteMoreSheet {...moreSheet} />
    </View>
  );
};
