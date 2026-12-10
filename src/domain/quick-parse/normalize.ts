/** One character folded for matching: lower case, accents and diaeresis removed, final sigma as σ. */
export const foldChar = (c: string): string =>
  c
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ς/g, 'σ');

export type Folded = {
  text: string;
  /** `map[i]`: where folded character i starts in the original; `map[text.length]` is the original length. */
  map: number[];
};

/** Folds `input` (case, accents, final sigma) keeping a map back to the original's indexes. */
export const fold = (input: string): Folded => {
  let text = '';
  const map: number[] = [];
  let index = 0;
  for (const c of input) {
    const f = foldChar(c);
    for (const ch of f) {
      text += ch;
      for (let k = 0; k < ch.length; k++) map.push(index);
    }
    index += c.length;
  }
  map.push(input.length);
  return { text, map };
};

/** A vocabulary word as rules see it. */
export const foldWord = (word: string): string => fold(word).text;
