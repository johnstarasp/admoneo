import { useIsFocused } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { useIdleFloat } from '@/components/delight/use-idle-float';
import type { HomeItem } from '@/domain/home';
import { askSkipOrDelete, confirmDelete } from '@/features/shared/delete-prompts';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';

import { flattenHome } from './home-list';
import { HomeScreen } from './HomeScreen';
import { useAllClearCelebration } from './use-all-clear-celebration';
import { useHomeSelection } from './use-home-selection';
import { useHomeViewModel, type HomeActionSource } from './use-home-view-model';

/**
 * Home's behaviour: the view model, haptics and delete prompts around each action, the All clear celebration and the
 * empty state's idle float (only while Home is focused). Draws HomeScreen.
 */
export const HomeScreenContainer = () => {
  const vm = useHomeViewModel();
  const t = useT();
  const isFocused = useIsFocused();
  const { onDone, onSnooze, onDelete, onSkip, onDeleteReminder } = vm;
  const { runKey: celebrationKey, noteDone } = useAllClearCelebration(vm.openToday, isFocused);
  const emptyIllustrationStyle = useIdleFloat(isFocused && vm.isEmpty);

  // Called as the Done check finishes drawing: the haptic lands with it.
  const done = useCallback(
    (occId: string, source: HomeActionSource) => {
      haptics.success();
      noteDone();
      onDone(occId, source);
    },
    [onDone, noteDone],
  );
  const snooze = useCallback(
    (occId: string, source: HomeActionSource) => {
      haptics.light();
      onSnooze(occId, source);
    },
    [onSnooze],
  );
  const heroDone = useCallback((occId: string) => done(occId, 'hero'), [done]);
  const heroSnooze = useCallback((occId: string) => snooze(occId, 'hero'), [snooze]);
  const remove = useCallback(
    (item: HomeItem) => {
      const { title } = item.reminder;
      haptics.light();
      if (onDelete(item) === 'askSkipOrDelete') {
        askSkipOrDelete(title, t, { onSkip: () => onSkip(item.occurrence.id), onDelete: () => onDeleteReminder(item) });
      } else {
        confirmDelete(title, t, () => onDeleteReminder(item));
      }
    },
    [onDelete, onSkip, onDeleteReminder, t],
  );

  const listed = useMemo(
    () => [...(vm.nextUp ? [vm.nextUp] : []), ...vm.sections.flatMap((s) => s.items)],
    [vm.nextUp, vm.sections],
  );
  const selection = useHomeSelection(listed, noteDone);
  const data = useMemo(
    () => flattenHome(vm.sections, vm.now, selection.selecting ? vm.nextUp : null),
    [vm.sections, vm.now, vm.nextUp, selection.selecting],
  );

  return (
    <HomeScreen
      data={data}
      now={vm.now}
      isEmpty={vm.isEmpty}
      subtitle={vm.subtitle}
      nextUp={vm.nextUp}
      showConsentCard={vm.showConsentCard}
      showSignInCard={vm.showSignInCard}
      onAnswerConsent={vm.answerConsent}
      onDismissSignInCard={vm.dismissSignInCard}
      onDone={done}
      onSnooze={snooze}
      onHeroDone={heroDone}
      onHeroSnooze={heroSnooze}
      onDelete={remove}
      celebrationKey={celebrationKey}
      emptyIllustrationStyle={emptyIllustrationStyle}
      selection={selection}
    />
  );
};
