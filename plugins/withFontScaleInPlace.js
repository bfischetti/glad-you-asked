const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * Changing the phone's text size updates the app in place. Without this Android recreates the
 * activity, which starts the app over and loses a Note that isn't saved yet.
 *
 * Not `density` (Display size) as well: React Native doesn't tell JavaScript about the new
 * dimensions, so the layout would be wrong until the next start.
 */
module.exports = function withFontScaleInPlace(config) {
  return withAndroidManifest(config, (manifest) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest.modResults);
    const changes = new Set((activity.$['android:configChanges'] ?? '').split('|').filter(Boolean));
    activity.$['android:configChanges'] = [...changes.add('fontScale')].join('|');
    return manifest;
  });
};
