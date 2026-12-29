import { bulletsToKeep, hasUnsaved } from '../draft';

const today = '2026-12-29';

describe('hasUnsaved', () => {
  const typed = (texts: string[], spokeOn = today) => ({ texts, spokeOn });

  it('takes text for a new Note', () => {
    expect(hasUnsaved(typed(['']), null)).toBe(false);
    expect(hasUnsaved(typed([' ', '\n']), null)).toBe(false);
    // The date isn't enough, whichever it is.
    expect(hasUnsaved(typed([''], '2026-12-01'), null)).toBe(false);
    expect(hasUnsaved(typed(['', 'Rome']), null)).toBe(true);
  });

  it('takes any change for a saved Note', () => {
    const saved = typed(['Loves jazz', 'Rome']);
    expect(hasUnsaved(typed(['Loves jazz', 'Rome']), saved)).toBe(false);
    expect(hasUnsaved(typed(['Loves jazz', 'Rome'], '2026-12-01'), saved)).toBe(true);
    expect(hasUnsaved(typed(['Loves jazz', 'Rome!']), saved)).toBe(true);
    expect(hasUnsaved(typed(['Loves jazz']), saved)).toBe(true);
    expect(hasUnsaved(typed(['Loves jazz', 'Rome', '']), saved)).toBe(true);
    expect(hasUnsaved(typed(['']), saved)).toBe(true);
  });
});

describe('bulletsToKeep', () => {
  it('keeps Bullets as typed, with empty ones among them', () => {
    const bullets = [
      { id: 'b-1', text: 'Rome ' },
      { id: null, text: '' },
    ];
    expect(bulletsToKeep(bullets)).toEqual(bullets);
  });

  it('keeps one empty Bullet when all the text was cleared', () => {
    const cleared = [
      { id: 'b-1', text: '' },
      { id: 'b-2', text: ' ' },
    ];
    expect(bulletsToKeep(cleared)).toEqual([{ id: 'b-1', text: '' }]);
  });
});
