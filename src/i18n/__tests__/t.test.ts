import { createTranslator } from '../translate';

const strings = {
  greeting: 'Hello',
  home: {
    title: 'Home',
    inTouch: 'in touch {{ago}}',
    seeing: 'Seeing {{names}} at {{time}}',
  },
} as const;

const t = createTranslator(strings);

describe('t', () => {
  it('returns a top-level string', () => {
    expect(t('greeting')).toBe('Hello');
  });

  it('returns a nested string by dotted key', () => {
    expect(t('home.title')).toBe('Home');
  });

  it('interpolates parameters', () => {
    expect(t('home.inTouch', { ago: '3 weeks ago' })).toBe('in touch 3 weeks ago');
    expect(t('home.seeing', { names: 'Martín, Lucía', time: '20:00' })).toBe(
      'Seeing Martín, Lucía at 20:00',
    );
  });

  it('interpolates numbers', () => {
    expect(t('home.inTouch', { ago: 3 })).toBe('in touch 3');
  });

  it('leaves unknown placeholders visible rather than dropping them', () => {
    expect(t('home.inTouch')).toBe('in touch {{ago}}');
  });

  it('throws on a missing key so mistakes surface in tests', () => {
    // @ts-expect-error: the key type rejects unknown keys at compile time too.
    expect(() => t('home.nope')).toThrow(/home\.nope/);
  });
});

describe('t with plurals', () => {
  const plural = createTranslator({
    ago: { weeks_one: '{{count}} week ago', weeks_other: '{{count}} weeks ago' },
  } as const);

  it('picks the _one or _other form from count', () => {
    expect(plural('ago.weeks', { count: 1 })).toBe('1 week ago');
    expect(plural('ago.weeks', { count: 3 })).toBe('3 weeks ago');
    expect(plural('ago.weeks', { count: 0 })).toBe('0 weeks ago');
  });

  it('still allows a specific form by its full key', () => {
    expect(plural('ago.weeks_one', { count: 1 })).toBe('1 week ago');
  });
});
