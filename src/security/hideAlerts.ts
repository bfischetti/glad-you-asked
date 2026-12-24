import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

interface AlertWindowsModule {
  hide(): Promise<void>;
  show(): Promise<void>;
}

/** Best effort: while locked, an alert that couldn't be hidden does nothing but close. */
const ignore = () => {};

/**
 * On iOS, hides alerts that are open until the returned function is called: they are above
 * everything, so no cover reaches them. Android covers its own. Does nothing in a build made
 * before the module existed.
 */
export function hideAlerts(): () => void {
  if (Platform.OS !== 'ios') return ignore;
  const alerts = requireOptionalNativeModule<AlertWindowsModule>('AlertWindows');
  alerts?.hide().catch(ignore);
  return () => void alerts?.show().catch(ignore);
}
