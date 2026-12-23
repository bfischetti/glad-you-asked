/** A short text as stored: trimmed, on one line, single spaces. */
export function tidyText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}
