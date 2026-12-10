import { PromptDialogContainer } from '@/components/PromptDialogContainer';
import { PromptSheet } from '@/components/PromptSheet';
import { useT } from '@/i18n';

import { usePromptHost } from './use-prompt-host';

/**
 * Draws the app's prompts (see prompts.ts), mounted once in the root layout: a confirm or a notice as a centered
 * dialog, a choice of three or more actions as an action sheet.
 */
export const PromptHost = () => {
  const t = useT();
  const host = usePromptHost();
  const { prompt } = host;
  if (!prompt) return null;
  if (host.kind === 'sheet') {
    return (
      <PromptSheet
        visible={host.visible}
        title={prompt.title}
        message={prompt.message}
        actions={host.sheetActions}
        cancelLabel={host.cancelLabel ?? t('actions.cancel')}
        onSelect={host.selectSheet}
        onClose={host.dismissSheet}
        onDismiss={host.onDismiss}
      />
    );
  }
  return (
    <PromptDialogContainer
      key={prompt.id}
      visible={host.visible}
      testID="prompt-dialog"
      title={prompt.title}
      message={prompt.message}
      buttons={host.dialogButtons}
      onCancel={host.cancel}
      onDismiss={host.onDismiss}
    />
  );
};
