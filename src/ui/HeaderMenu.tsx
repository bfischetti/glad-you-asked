import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { showMenu, type MenuItem } from './dialogs';

interface HeaderMenuProps {
  /** What the actions are about; the iOS action sheet shows it. */
  title: string;
  items: readonly MenuItem[];
  testID?: string;
}

/** The ⋯ button in a header: an action sheet on iOS, a menu below the button on Android. */
export function HeaderMenu({ title, items, testID }: HeaderMenuProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const isIos = Platform.OS === 'ios';
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={t('common.more')}
        onPress={() => (isIos ? showMenu(title, items) : setOpen(true))}
        android_ripple={{ color: theme.colors.surfacePressed, borderless: true }}
        style={[styles.button, { width: theme.size.minTapTarget, height: theme.size.minTapTarget }]}
      >
        <Ionicons
          name={isIos ? 'ellipsis-horizontal-circle-outline' : 'ellipsis-vertical'}
          size={theme.size.icon}
          color={theme.colors.text}
        />
      </Pressable>
      {open ? <AndroidMenu items={items} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function AndroidMenu({ items, onClose }: { items: readonly MenuItem[]; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { colors, space, size, radius, elevation } = theme;
  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        testID="menu-backdrop"
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <View
        accessibilityRole="menu"
        style={[
          styles.menu,
          {
            top: insets.top + space.xs,
            right: insets.right + space.sm,
            minWidth: 4 * size.minTapTarget,
            maxHeight: '80%',
            paddingVertical: space.sm,
            borderRadius: radius.md,
            backgroundColor: colors.surface,
            elevation: elevation.overlay.elevation,
          },
        ]}
      >
        <ScrollView style={styles.shrink}>
          {items.map(({ label, destructive, onPress }) => (
            <Pressable
              key={label}
              accessibilityRole="menuitem"
              onPress={() => {
                onClose();
                onPress();
              }}
              android_ripple={{ color: colors.surfacePressed }}
              style={[
                styles.item,
                { minHeight: size.minTapTarget, paddingHorizontal: space.lg },
                { paddingVertical: space.sm },
              ]}
            >
              <AppText color={destructive ? 'danger' : 'text'}>{label}</AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', maxWidth: '80%', overflow: 'hidden' },
  shrink: { flexGrow: 0, flexShrink: 1 },
  item: { justifyContent: 'center' },
});
