/**
 * Hands the Recovery phrase from the row that asked for the passcode to the screen that shows it.
 * In memory, never in the route, so opening the route in another way shows no words.
 */
let phrase: string | null = null;

export function setPhraseToShow(next: string | null): void {
  phrase = next;
}

export function getPhraseToShow(): string | null {
  return phrase;
}
