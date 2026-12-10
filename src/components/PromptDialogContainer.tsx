import { useCallback, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, type Text as RNText } from 'react-native';
import { interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { DIALOG_START_SCALE } from './constants';
import type { PromptDialogButtonSpec } from './prompt-dialog-button';
import { PromptDialog } from './PromptDialog';
import { useDialogPresence } from './use-dialog-presence';

type PromptDialogContainerProps = {
  /** Asked to show; it stays up while it fades out. */
  visible: boolean;
  testID: string;
  title: string;
  message?: string;
  buttons: PromptDialogButtonSpec[];
  /** Back and a tap on the dim; leave out when they should do nothing (no cancel button). */
  onCancel?: () => void;
  /** It has gone (iOS: the modal reports it; Android: once it has faded out). */
  onDismiss: () => void;
};

/** A prompt dialog's behaviour: the dim at once, the card fading in, the screen reader on its title. Draws PromptDialog. */
export const PromptDialogContainer = ({ visible, testID, title, message, buttons, onCancel, onDismiss }: PromptDialogContainerProps) => {
  const { mounted, card, scrim } = useDialogPresence(visible, onDismiss);
  const titleRef = useRef<ComponentRef<typeof RNText>>(null);
  const cardStyle = useAnimatedStyle(() => ({
    opacity: card.get(),
    transform: [{ scale: interpolate(card.get(), [0, 1], [DIALOG_START_SCALE, 1]) }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.get() }));
  // VoiceOver / TalkBack start on the title, so it is read first.
  const onShow = useCallback(() => {
    if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
  }, []);
  const onRequestClose = useCallback(() => onCancel?.(), [onCancel]);
  return (
    <PromptDialog
      visible={mounted}
      testID={testID}
      title={title}
      message={message}
      buttons={buttons}
      onRequestClose={onRequestClose}
      onDismiss={onDismiss}
      onShow={onShow}
      titleRef={titleRef}
      cardStyle={cardStyle}
      scrimStyle={scrimStyle}
    />
  );
};
