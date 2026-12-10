import { act } from '@testing-library/react-native';

import { currentPrompt, settlePrompt, type Prompt } from '@/features/shared/prompts';

/** The prompt on screen (showAlert), or null. */
export const shownPrompt = (): Prompt | null => currentPrompt();

/** Answers the prompt on screen with the button labelled `text`, as if the host had closed it and run the button. */
export const pressPromptButton = async (text: string): Promise<void> => {
  const prompt = currentPrompt();
  if (!prompt) throw new Error(`No prompt is showing (wanted to press "${text}")`);
  const button = prompt.buttons.find((b) => b.text === text);
  if (!button) throw new Error(`The prompt "${prompt.title}" has no "${text}" button`);
  settlePrompt(prompt.id);
  await act(async () => button.onPress?.());
};
