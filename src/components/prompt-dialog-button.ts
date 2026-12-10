/** How a prompt dialog button reads: the main action, the way out, or one that destroys something. */
export type PromptDialogTone = 'default' | 'cancel' | 'destructive';

/** One button of a prompt dialog. */
export type PromptDialogButtonSpec = { testID: string; label: string; tone: PromptDialogTone; onPress: () => void };
