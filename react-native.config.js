/** Google Drive backups are for Android only, so Google's SDK stays out of the iPhone app. */
module.exports = {
  dependencies: { '@react-native-google-signin/google-signin': { platforms: { ios: null } } },
};
