import { useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, View, type TextInput } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { useSuccessPulse } from '@/components/delight/use-success-pulse';
import { useSheetChoice } from '@/components/use-sheet-choice';
import type { NoteKind } from '@/domain/notes';
import { useFocusAfterTransition } from '@/features/edit/use-focus-after-transition';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { ChecklistEditorContainer } from './components/ChecklistEditorContainer';
import { NoteNotFound } from './components/NoteNotFound';
import { NoteRemindersSectionContainer } from './components/NoteRemindersSectionContainer';
import { confirmDiscardNewNote } from './note-actions';
import { closeNote } from './notes-navigation';
import { NoteScreen } from './NoteScreen';
import { styles } from './NoteScreen.styles';
import { useChecklistTick } from './use-checklist-tick';
import { useNoteViewModel, type NoteSource } from './use-note-view-model';

type NoteScreenContainerProps = { source: NoteSource };

/**
 * The note editor's behaviour: the view model, saving on blur / leaving (and dropping a note left empty),
 * title focus for a new note, the checklist editor for a checklist, and the header's Done (keyboard up) or
 * More (keyboard down; converts text ↔ checklist). A new note (not stored until Save) has Cancel / More / Save
 * instead, and leaving it with something typed asks first.
 */
export const NoteScreenContainer = ({ source }: NoteScreenContainerProps) => {
  const vm = useNoteViewModel(source);
  const t = useT();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const keyboardVisible = useKeyboardState((s) => s.isVisible);
  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const bodyRef = useRef<ComponentRef<typeof TextInput>>(null);

  useFocusAfterTransition(titleRef, vm.status === 'ready' && vm.isNew);

  // Ticking: the ticked item's strike-through sweeps in; the last open item pulses the title, with a haptic.
  const tick = useChecklistTick(vm.items, vm.toggleItem);
  const titleStyle = useSuccessPulse(tick.pulseKey);

  // Leaving (the route is removed) saves what was typed and drops the note if it is still empty; blur saves.
  const { flush, leave } = vm;
  const latest = useRef({ flush, leave });
  useEffect(() => {
    latest.current = { flush, leave };
  });
  useEffect(() => {
    const offRemoved = navigation.addListener('removed', () => void latest.current.leave());
    const offBlur = navigation.addListener('blur', () => void latest.current.flush());
    return () => {
      offBlur();
      // `removed` arrives after the screen has unmounted: stay subscribed until the next microtask.
      queueMicrotask(offRemoved);
    };
  }, [navigation]);

  // A new note with something typed: Cancel, swipe back and Android back ask before dropping it. Discard stores
  // nothing. Off once Save is pressed (canSave turns false).
  const { discardNew, saveNew } = vm;
  const [discarded, setDiscarded] = useState(false);
  const disablePrevention = usePreventRemove(vm.canSave && !discarded, ({ repeat }) => {
    Keyboard.dismiss();
    confirmDiscardNewNote(t, () => {
      discardNew();
      setDiscarded(true);
      repeat();
    });
  });
  // Save closes at once and the note is written when the screen is removed (see `leave`), so the list updates
  // after the pop. The guard is turned off first, in this frame, so Save's own close is never asked about. The
  // keyboard goes down before the screen closes: closing with it up crashed Android (header views re-attached mid-pop).
  const onSave = useCallback(() => {
    Keyboard.dismiss();
    disablePrevention();
    saveNew();
  }, [disablePrevention, saveNew]);

  // Return on the title: on to the body, or to a checklist's first open item (a new one when there is none).
  const { kind, focusFirstItem, switchKind } = vm;
  const onSubmitTitle = useCallback(() => {
    if (kind === 'checklist') focusFirstItem();
    else bodyRef.current?.focus();
  }, [kind, focusFirstItem]);
  const onDone = useCallback(() => Keyboard.dismiss(), []);
  const onFocusTitle = useCallback(() => titleRef.current?.focus(), []);
  // More opens the More sheet; Convert closes it and converts once it has gone (a confirm may follow).
  const more = useSheetChoice<NoteKind>();
  const { open: openMore, choose: chooseMore } = more;
  const onMore = useCallback(() => openMore(kind), [openMore, kind]);
  const onConvert = useCallback(() => chooseMore(switchKind), [chooseMore, switchKind]);
  const { makeReminder } = vm;
  const onMakeReminder = useCallback(() => void makeReminder(), [makeReminder]);

  if (vm.status === 'notFound') return <NoteNotFound onBack={closeNote} />;
  if (vm.status === 'loading') return <View style={[styles.fill, { backgroundColor: colors.background }]} />;

  return (
    <NoteScreen
      title={vm.title}
      body={vm.body}
      titleRef={titleRef}
      bodyRef={bodyRef}
      titleStyle={titleStyle}
      onSubmitTitle={onSubmitTitle}
      onChangeTitle={vm.setTitle}
      onChangeBody={vm.setBody}
      headerAction={vm.isNewNote ? 'save' : keyboardVisible ? 'done' : 'more'}
      onDone={onDone}
      onCancel={vm.cancelNew}
      onSave={onSave}
      canSave={vm.canSave}
      showActions={!vm.isNewNote}
      onMore={onMore}
      moreSheet={{
        visible: more.visible,
        kind: more.target ?? kind,
        onConvert,
        onClose: more.close,
        onDismiss: more.onDismiss,
      }}
      bodyEditable={!vm.converting}
      checklist={
        kind === 'checklist' ? (
          <ChecklistEditorContainer
            items={vm.items}
            focusItemId={vm.focusItemId}
            focusTitle={vm.focusTitleRequested}
            onFocusHandled={vm.focusHandled}
            onFocusTitle={onFocusTitle}
            editable={!vm.converting}
            onAddItemAfter={vm.addItemAfter}
            onEditItem={vm.editItem}
            onDeleteItem={vm.deleteItem}
            onRemoveItemIfEmpty={vm.removeItemIfEmpty}
            onToggleItem={tick.toggle}
            tickedId={tick.tickedId}
            onMoveOpenItem={vm.moveOpenItem}
            onUntickAll={vm.untickAll}
            onItemFocused={vm.itemFocused}
          />
        ) : null
      }
      categories={vm.categories}
      category={vm.category}
      onChangeCategory={vm.setCategory}
      pinned={vm.pinned}
      archived={vm.archived}
      onTogglePin={vm.togglePin}
      onToggleArchive={vm.toggleArchive}
      onDelete={vm.deleteNote}
      onMakeReminder={onMakeReminder}
      reminders={source.mode === 'existing' ? <NoteRemindersSectionContainer noteId={source.id} /> : null}
    />
  );
};
