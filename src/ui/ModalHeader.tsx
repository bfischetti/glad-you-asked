import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface ModalHeaderProps {
  title?: string;
  onClose: () => void;
}

/** Modal top bar: "Cancel" text on iOS, a close icon on Android, optional centred title. */
export function ModalHeader({ title, onClose }: ModalHeaderProps) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { minHeight: theme.size.minTapTarget }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={Platform.OS === 'ios' ? undefined : t('common.close')}
        onPress={onClose}
        hitSlop={theme.space.sm}
        testID="modal-close"
        style={[styles.side, { minWidth: theme.size.minTapTarget }]}
      >
        {Platform.OS === 'ios' ? (
          <AppText color="accentText">{t('common.cancel')}</AppText>
        ) : (
          <Ionicons name="close" size={theme.size.icon} color={theme.colors.text} />
        )}
      </Pressable>
      {title ? (
        <AppText variant="bodyStrong" accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
      ) : null}
      <View style={[styles.side, { minWidth: theme.size.minTapTarget }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' },
  side: { justifyContent: 'center', alignItems: 'flex-start' },
  title: { flex: 1, textAlign: 'center' },
});
