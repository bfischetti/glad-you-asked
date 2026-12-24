import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import type { MenuItem } from './dialogs';
import { useMenu } from './useMenu';

interface HeaderMenuProps {
  /** What the actions are about; the iOS action sheet shows it. */
  title: string;
  items: readonly MenuItem[];
  testID?: string;
}

/** The ⋯ button in a header. */
export function HeaderMenu({ title, items, testID }: HeaderMenuProps) {
  const theme = useTheme();
  const { open, menu } = useMenu(title, items);
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={t('common.more')}
        onPress={() => open()}
        android_ripple={{ color: theme.colors.surfacePressed, borderless: true }}
        style={[styles.button, { width: theme.size.minTapTarget, height: theme.size.minTapTarget }]}
      >
        <Ionicons
          name={Platform.OS === 'ios' ? 'ellipsis-horizontal-circle-outline' : 'ellipsis-vertical'}
          size={theme.size.icon}
          color={theme.colors.text}
        />
      </Pressable>
      {menu}
    </>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
});
