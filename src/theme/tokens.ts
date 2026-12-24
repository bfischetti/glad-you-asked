/**
 * Glad You Asked: design tokens.
 *
 * Source of truth: docs/design/DESIGN.md. Keep the two in step.
 * Pure TypeScript, no imports: safe to use from src/domain tests and from React.
 *
 * Coders: implement `useTheme()` in src/theme/ (e.g. src/theme/useTheme.ts) as
 *   const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
 *   return useMemo(() => buildTheme(scheme, Platform.OS === 'ios' ? 'ios' : 'android'), [scheme]);
 * and type it as `UseTheme`. Never hardcode a colour, size or duration in a component.
 */

export type ColorScheme = 'light' | 'dark';
export type PlatformName = 'ios' | 'android';

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

/** Semantic colour roles. Components use roles, never raw palette values. */
export interface ColorTokens {
  /** Screen background: warm paper. */
  background: string;
  /** Cards, sheets, inputs. */
  surface: string;
  /** Grouped / inset areas (Settings groups, chip bar, search field fill). */
  surfaceMuted: string;
  /** Pressed state overlay for rows and cards. */
  surfacePressed: string;
  /** Hairlines and card outlines. Decorative, not for meaning. */
  border: string;
  /** Input outlines and checkbox borders: meets 3:1 against background and surface. */
  borderStrong: string;

  /** Body text, names. */
  text: string;
  /** Secondary text: dates, "in touch 3 weeks ago", section helpers. */
  textSecondary: string;
  /** Open Follow-ups older than 90 days. Still AA (4.5:1) on surface. */
  textFaded: string;
  /** Placeholder text in inputs. AA on surface. */
  textPlaceholder: string;

  /** Primary action fill ("Write about…", Save), links, focused input outline. */
  accent: string;
  /** Text and icons on `accent`. */
  onAccent: string;
  /** Android's switch while it is on. iOS always has a white one. */
  switchThumb: string;
  /** Accent used as text/icon on background or surface (links, selected chip text). */
  accentText: string;
  /** Soft accent fill: selected chips, picked Friends, today's Upcoming row. */
  accentSoft: string;
  /** Pressed state of `accent` fills. */
  accentPressed: string;

  /** Follow-up checkbox (ticked fill) and #followup chip text. */
  followup: string;
  followupSoft: string;
  /** Situation checkbox (ticked fill) and #situation chip text. */
  situation: string;
  situationSoft: string;
  /** Sensitive marker icon and label. */
  sensitive: string;
  sensitiveSoft: string;
  /** Free-form tag text (#call, #work) inside bullets. */
  tagText: string;

  /** Destructive actions: Delete buttons, error text. */
  danger: string;
  onDanger: string;
  dangerSoft: string;
  /** Snackbar background and its text. */
  snackbar: string;
  onSnackbar: string;

  /** Modal scrim behind sheets and dialogs. */
  scrim: string;
  /** Focus ring for keyboard / switch-access users. */
  focusRing: string;
}

export const lightColors: ColorTokens = {
  background: '#FBF8F3',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EEE6',
  surfacePressed: '#EDE6DB',
  border: '#E6DFD3',
  borderStrong: '#8F857A',

  text: '#2A2622',
  textSecondary: '#655D54',
  textFaded: '#7A7066',
  textPlaceholder: '#70675E',

  accent: '#A84B24',
  onAccent: '#FFFFFF',
  switchThumb: '#FFFFFF',
  accentText: '#A04620',
  accentSoft: '#F6E4D9',
  accentPressed: '#8E3D1B',

  followup: '#A84B24',
  followupSoft: '#F6E4D9',
  situation: '#2F6656',
  situationSoft: '#DDEDE7',
  sensitive: '#7D4A72',
  sensitiveSoft: '#F1E3EE',
  tagText: '#5D6170',

  danger: '#B3261E',
  onDanger: '#FFFFFF',
  dangerSoft: '#F9DEDC',
  snackbar: '#2A2622',
  onSnackbar: '#F7F2EA',

  scrim: 'rgba(26, 23, 20, 0.40)',
  focusRing: '#A84B24',
};

export const darkColors: ColorTokens = {
  background: '#1A1714',
  surface: '#24201C',
  surfaceMuted: '#2D2823',
  surfacePressed: '#36302A',
  border: '#3A342E',
  borderStrong: '#7E7469',

  text: '#F2ECE4',
  textSecondary: '#B8AEA2',
  textFaded: '#9A9085',
  textPlaceholder: '#988E83',

  accent: '#E8916A',
  onAccent: '#1A1714',
  switchThumb: '#F2ECE4',
  accentText: '#EE9C77',
  accentSoft: '#47302A',
  accentPressed: '#D27C55',

  followup: '#E8916A',
  followupSoft: '#47302A',
  situation: '#7FC2AC',
  situationSoft: '#23382F',
  sensitive: '#D9A6CE',
  sensitiveSoft: '#3D2A39',
  tagText: '#AEB2C0',

  danger: '#F2B8B5',
  onDanger: '#601410',
  dangerSoft: '#4A2523',
  snackbar: '#F2ECE4',
  onSnackbar: '#2A2622',

  scrim: 'rgba(0, 0, 0, 0.55)',
  focusRing: '#EE9C77',
};

export const colors: Record<ColorScheme, ColorTokens> = {
  light: lightColors,
  dark: darkColors,
};

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

/**
 * System fonts only (SF Pro on iOS, Roboto on Android): fastest to load and
 * honour Dynamic Type / font scale. `fontFamily` undefined means system default.
 * Sizes are in points/dp at 100% scale; let the OS scale them (allowFontScaling).
 */
export interface TextStyleToken {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700';
  letterSpacing?: number;
  /** Cap for OS font scaling. Undefined = uncapped (body copy must stay uncapped). */
  maxFontSizeMultiplier?: number;
}

/**
 * Cap for text in bars that stay on screen (modal headers, the bar above the keyboard), so
 * they leave room for the content between them. DESIGN §4.
 */
export const barMaxFontSizeMultiplier = 1.5;

export type TextVariant =
  | 'largeTitle' // Home "Glad You Asked" large title (iOS), screen titles
  | 'title' // Friend name on Brief and Capture
  | 'heading' // Section headings: Follow-ups, Situations, Upcoming
  | 'body' // Bullets, names in rows, inputs
  | 'bodyStrong' // Friend name in a row, button labels
  | 'callout' // Secondary row line, Spoke on line, helper copy
  | 'footnote' // Dates in note headers, "done 3 Jan", counts
  | 'label' // Chips, small buttons
  | 'overline'; // Tiny uppercase section labels (Combined brief per-Friend meta)

export type TypeScale = Record<TextVariant, TextStyleToken>;

export const typeScaleIos: TypeScale = {
  largeTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700',
    letterSpacing: 0.37,
    maxFontSizeMultiplier: 1.5,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: 0.36,
    maxFontSizeMultiplier: 1.6,
  },
  heading: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400', letterSpacing: -0.41 },
  bodyStrong: { fontSize: 17, lineHeight: 24, fontWeight: '600', letterSpacing: -0.41 },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.24 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: -0.24,
    maxFontSizeMultiplier: 1.8,
  },
  overline: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.6,
    maxFontSizeMultiplier: 1.8,
  },
};

export const typeScaleAndroid: TypeScale = {
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '400', maxFontSizeMultiplier: 1.5 },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '500', maxFontSizeMultiplier: 1.6 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '500' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0.15 },
  bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: '500', letterSpacing: 0.15 },
  callout: { fontSize: 14, lineHeight: 20, fontWeight: '400', letterSpacing: 0.25 },
  footnote: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0.4 },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0.1,
    maxFontSizeMultiplier: 1.8,
  },
  overline: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0.5,
    maxFontSizeMultiplier: 1.8,
  },
};

export const typeScale: Record<PlatformName, TypeScale> = {
  ios: typeScaleIos,
  android: typeScaleAndroid,
};

// ---------------------------------------------------------------------------
// Space, size, radius
// ---------------------------------------------------------------------------

/** 4-pt grid. */
export const space = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;
export type SpaceToken = keyof typeof space;

export const size = {
  /** Minimum tap target, both platforms (Android 48dp; above iOS 44pt). */
  minTapTarget: 48,
  /** Height of the bottom primary action ("Write about…", "Add note", Save in forms). */
  primaryButtonHeight: 56,
  /** Secondary / dialog buttons. */
  buttonHeight: 48,
  /** Chips in the tag bar and filters (visual height; hit area padded to 48). */
  chipHeight: 36,
  /** Checkbox visual size (hit area is the whole row, ≥ 48). */
  checkbox: 24,
  /** Standard icon. */
  icon: 24,
  iconSmall: 18,
  /** Friend row / Upcoming row minimum height. */
  rowMinHeight: 64,
  /** Horizontal screen padding. */
  screenPadding: 16,
  /** Readable max width for text on tablets / landscape. */
  maxContentWidth: 640,
  /** Hairline: use StyleSheet.hairlineWidth in code; this is the fallback. */
  hairline: 1,
} as const;
export type SizeToken = keyof typeof size;

export const radius = {
  none: 0,
  sm: 6, // checkboxes, small tags
  md: 12, // cards, inputs, Upcoming rows
  lg: 20, // bottom sheets (top corners), dialogs
  pill: 999, // chips, primary button
} as const;
export type RadiusToken = keyof typeof radius;

// ---------------------------------------------------------------------------
// Elevation
// ---------------------------------------------------------------------------

/** Used sparingly: only things that float above content. Cards use `border`, not shadow. */
export interface ElevationToken {
  /** Android `elevation`. */
  elevation: number;
  /** iOS shadow. Colour is always #000; dark mode relies on surface tone instead. */
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffsetY: number;
}

export const elevation = {
  flat: { elevation: 0, shadowOpacity: 0, shadowRadius: 0, shadowOffsetY: 0 },
  /** Bottom action dock while content scrolls under it. */
  dock: { elevation: 4, shadowOpacity: 0.08, shadowRadius: 8, shadowOffsetY: -2 },
  /** Extended FAB / floating primary button. */
  floating: { elevation: 6, shadowOpacity: 0.16, shadowRadius: 12, shadowOffsetY: 4 },
  /** Sheets, dialogs, snackbar. */
  overlay: { elevation: 12, shadowOpacity: 0.2, shadowRadius: 24, shadowOffsetY: 8 },
} as const satisfies Record<string, ElevationToken>;
export type ElevationLevel = keyof typeof elevation;

// ---------------------------------------------------------------------------
// Motion and haptics
// ---------------------------------------------------------------------------

export const motion = {
  duration: {
    instant: 0,
    fast: 120, // checkbox tick, chip select, press feedback
    base: 200, // Follow-up / Situation leaving the open list, row insert/remove
    slow: 300, // sheet present / dismiss, screen-level fades
  },
  /** Cubic-bezier control points; map to Easing.bezier(...) in code. */
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    enter: [0, 0, 0, 1] as const,
    exit: [0.3, 0, 1, 1] as const,
  },
  /** How long a ticked Follow-up / Situation stays (struck through) before leaving the open list. */
  tickLingerMs: 600,
  /** Snackbar visible time. */
  snackbarMs: 5000,
  /** Delay before showing a loading skeleton (avoid flashes on fast SQLite reads). */
  loadingDelayMs: 300,
} as const;

/**
 * Haptic intents; map to expo-haptics in code. Never haptics on scroll or typing.
 * When the OS has reduce-motion on, animations collapse to `instant` but haptics stay.
 */
export const haptics = {
  /** Ticking or unticking a Follow-up / Situation. */
  tick: 'selection',
  /** Picking a Friend in "Write about…", selecting a chip. */
  select: 'selection',
  /** Note saved. */
  save: 'success',
  /** A destructive confirm dialog appears (Delete). */
  destructive: 'warning',
  /** Save failed. */
  error: 'error',
} as const;
export type HapticIntent = keyof typeof haptics;
export type HapticKind = (typeof haptics)[HapticIntent];

// ---------------------------------------------------------------------------
// Domain-facing constants the UI needs
// ---------------------------------------------------------------------------

/** Opacity is NOT used for fading: use colors.textFaded so contrast stays AA. */
export const fade = {
  /** Ticked (Done) bullet in a Note: strike-through plus textSecondary. */
  doneTextColorRole: 'textSecondary',
  /** Open Follow-up older than the threshold. */
  staleTextColorRole: 'textFaded',
} as const satisfies Record<string, keyof ColorTokens>;

// ---------------------------------------------------------------------------
// Theme contract
// ---------------------------------------------------------------------------

export interface Theme {
  scheme: ColorScheme;
  platform: PlatformName;
  colors: ColorTokens;
  type: TypeScale;
  space: typeof space;
  size: typeof size;
  radius: typeof radius;
  elevation: typeof elevation;
  motion: typeof motion;
  haptics: typeof haptics;
}

/** The hook coders implement (follows the OS appearance; no in-app theme setting in v1). */
export type UseTheme = () => Theme;

export function buildTheme(scheme: ColorScheme, platform: PlatformName): Theme {
  return {
    scheme,
    platform,
    colors: colors[scheme],
    type: typeScale[platform],
    space,
    size,
    radius,
    elevation,
    motion,
    haptics,
  };
}
