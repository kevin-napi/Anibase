/**
 * Tidies text people typed: drops control characters and ones that reorder or
 * hide text, and leaves at most one empty line in a row. Text with nothing to
 * see in it becomes empty.
 */
export function cleanText(value: unknown): string {
  const text = String(value ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{C}\n\u200d]/gu, "")
    .replace(/[\u115f\u1160\u2800\u3164\uffa0]/g, "") // Blank letters.
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return /[^\p{C}\p{M}\s]/u.test(text) ? text : "";
}

/** Text for SQL's LIKE that finds exactly what was typed, anywhere. */
export const containing = (words: string) =>
  `%${words.replace(/[\\%_]/g, "\\$&")}%`;
