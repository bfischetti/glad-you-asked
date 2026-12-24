const {
  AndroidConfig,
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
} = require('expo/config-plugins');

/** `accent` in src/theme/tokens.ts; a test keeps them the same. */
const ACCENT = { light: '#A84B24', dark: '#E8916A' };

const withColor = (value) => (config) => {
  config.modResults = AndroidConfig.Colors.assignColorValue(config.modResults, {
    name: 'accent',
    value,
  });
  return config;
};

/**
 * What Android draws by itself takes its colour from the theme: dialog buttons, the date and time
 * pickers, the text cursor and selection. Without this they are the default teal.
 */
module.exports = function withAndroidAccent(config) {
  config = withAndroidColors(config, withColor(ACCENT.light));
  config = withAndroidColorsNight(config, withColor(ACCENT.dark));
  return withAndroidStyles(config, (styles) => {
    styles.modResults = AndroidConfig.Styles.assignStylesValue(styles.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'colorAccent',
      value: '@color/accent',
    });
    return styles;
  });
};
module.exports.ACCENT = ACCENT;
