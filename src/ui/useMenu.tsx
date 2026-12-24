import { useState, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { showActionSheet, type MenuItem } from './dialogs';

/**
 * Actions on `title`: an action sheet on iOS, a menu on Android. Render `menu` next to what opens
 * it. `open` takes the height of the tap (`nativeEvent.pageY`), where the menu goes on Android;
 * without one it goes below the header.
 */
export function useMenu(
  title: string,
  items: readonly MenuItem[],
): { open: (y?: number) => void; menu: ReactNode } {
  const [shown, setShown] = useState<{ y?: number } | null>(null);
  return {
    open: (y) => (Platform.OS === 'ios' ? showActionSheet(title, items) : setShown({ y })),
    menu: shown ? <AndroidMenu y={shown.y} items={items} onClose={() => setShown(null)} /> : null,
  };
}

function AndroidMenu({
  y,
  items,
  onClose,
}: {
  y: number | undefined;
  items: readonly MenuItem[];
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { colors, space, size, radius, elevation } = theme;
  const top = Math.max(y ?? 0, insets.top + space.xs);
  // Up from a tap in the lower half, so that it always has half the screen.
  const place =
    top <= height / 2
      ? { top, maxHeight: height - top - insets.bottom - space.sm }
      : { bottom: height - top, maxHeight: top - insets.top - space.sm };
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
        testID="menu"
        accessibilityRole="menu"
        style={[
          styles.menu,
          place,
          {
            right: insets.right + space.sm,
            minWidth: 4 * size.minTapTarget,
            paddingVertical: space.sm,
            borderRadius: radius.md,
            backgroundColor: colors.surface,
            // In dark, no shadow shows where it ends over a card, which has the same colour.
            borderColor: colors.border,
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
  menu: { position: 'absolute', maxWidth: '80%', overflow: 'hidden', borderWidth: 1 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  item: { justifyContent: 'center' },
});
