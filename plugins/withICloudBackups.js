const { withEntitlementsPlist } = require('expo/config-plugins');

/**
 * Lets the iPhone app keep backups in iCloud Drive (docs/adr/0005), but only if
 * `extra.icloudContainerId` is set. Without it the app builds and signs as if this wasn't here.
 */
module.exports = function withICloudBackups(config) {
  const container = config.extra?.icloudContainerId;
  if (!container) return config;
  return withEntitlementsPlist(config, (entitlements) => {
    Object.assign(entitlements.modResults, {
      'com.apple.developer.icloud-container-identifiers': [container],
      'com.apple.developer.icloud-services': ['CloudDocuments'],
      'com.apple.developer.ubiquity-container-identifiers': [container],
    });
    return entitlements;
  });
};
