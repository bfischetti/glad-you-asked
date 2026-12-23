import { offsetToReveal } from '../useRevealBullet';

describe('offsetToReveal', () => {
  const view = { top: 100, height: 200 };
  it.each([
    ['in view', { top: 150, height: 48 }, null],
    ['just in view', { top: 252, height: 48 }, null],
    ['below', { top: 300, height: 48 }, 148],
    ['partly above', { top: 80, height: 48 }, 80],
    ['taller than the view, end below', { top: 90, height: 260 }, 150],
    ['taller than the view, end in view', { top: 20, height: 250 }, null],
  ])('%s', (_, item, expected) => {
    expect(offsetToReveal(item, view, true)).toBe(expected);
  });

  it('does not jump to the end while the cursor is higher up in a tall Bullet', () => {
    expect(offsetToReveal({ top: 90, height: 260 }, view, false)).toBeNull();
    expect(offsetToReveal({ top: 300, height: 48 }, view, false)).toBe(148);
  });
});
