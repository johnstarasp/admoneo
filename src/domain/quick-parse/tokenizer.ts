import { fold } from './normalize';
import type { Token } from './types';

const isWordChar = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const isDigit = (c: string | undefined): boolean => c !== undefined && /\d/.test(c);
const isLetter = (c: string | undefined): boolean => c !== undefined && /\p{L}/u.test(c);

/**
 * Splits text into word tokens on its folded form. A token keeps `:`, `.` and `/` between digits ("18:30",
 * "18.30", "5/1/2027") and dots between single letters ("p.m.", "π.μ.", read as "pm", "πμ"). Each token
 * carries its range in the original text.
 */
export const tokenize = (input: string): Token[] => {
  const { text, map } = fold(input);
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    if (!isWordChar(text[i])) {
      i++;
      continue;
    }
    const start = i;
    let letterRun = 0; // letters since the last non-letter, to tell "p.m" from "etc.m"
    let dotted = false;
    while (i < text.length) {
      const c = text[i];
      if (isWordChar(c)) {
        letterRun = isLetter(c) ? letterRun + 1 : 0;
        i++;
        continue;
      }
      const prev = text[i - 1];
      const next = text[i + 1];
      if ((c === ':' || c === '.' || c === '/') && isDigit(prev) && isDigit(next)) {
        letterRun = 0;
        i++;
        continue;
      }
      if (c === '.' && letterRun === 1 && isLetter(next) && !isLetter(text[i + 2])) {
        dotted = true;
        letterRun = 0;
        i++;
        continue;
      }
      if (c === '.' && dotted && letterRun === 1) i++; // the closing dot of "p.m."
      break;
    }
    const raw = text.slice(start, i);
    const word = /\p{L}/u.test(raw) ? raw.replace(/\./g, '') : raw;
    tokens.push({ text: word, start: map[start], end: map[i] });
  }
  return tokens;
};
