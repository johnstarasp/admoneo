import { ActionSheet } from './ActionSheet';
import type { SheetAction } from './sheet-action';
import { Text } from './Text';

type PromptSheetProps = {
  visible: boolean;
  title: string;
  message?: string;
  actions: SheetAction[];
  cancelLabel: string;
  onSelect: (key: string) => void;
  onClose: () => void;
  onDismiss: () => void;
};

/** A prompt that offers a choice of actions: the app's action sheet, with the prompt's message under its title. */
export const PromptSheet = ({ visible, title, message, actions, cancelLabel, onSelect, onClose, onDismiss }: PromptSheetProps) => (
  <ActionSheet
    visible={visible}
    testID="prompt-sheet"
    title={title}
    subtitle={
      message ? (
        <Text variant="body" color="textMuted">
          {message}
        </Text>
      ) : null
    }
    actions={actions}
    cancelLabel={cancelLabel}
    onSelect={onSelect}
    onClose={onClose}
    onDismiss={onDismiss}
  />
);
