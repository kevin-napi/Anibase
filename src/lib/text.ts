/**
 * Tidies text people typed: drops control characters and ones that reorder or
 * hide text, and leaves at most one empty line in a row.
 */
export function cleanText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{C}\n\u200d]/gu, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
