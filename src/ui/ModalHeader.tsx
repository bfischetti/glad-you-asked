import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { barMaxFontSizeMultiplier } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface ModalHeaderProps {
  title?: string;
  /** Spoken instead of the title, when it needs more context. */
  titleA11y?: string;
  onClose: () => void;
  /** A text button on the right. */
  action?: { label: string; onPress: () => void; disabled?: boolean; testID?: string };
}

/** Modal top bar: "Cancel" text on iOS, a close icon on Android, optional centred title and action. */
export function ModalHeader({ title, titleA11y, onClose, action }: ModalHeaderProps) {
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
          <AppText color="accentText" maxFontSizeMultiplier={barMaxFontSizeMultiplier}>
            {t('common.cancel')}
          </AppText>
        ) : (
          <Ionicons name="close" size={theme.size.icon} color={theme.colors.text} />
        )}
      </Pressable>
      {title ? (
        <AppText
          variant="bodyStrong"
          maxFontSizeMultiplier={barMaxFontSizeMultiplier}
          accessibilityRole="header"
          accessibilityLabel={titleA11y}
          style={styles.title}
        >
          {title}
        </AppText>
      ) : (
        <View style={styles.title} />
      )}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !!action.disabled }}
          disabled={action.disabled}
          onPress={action.onPress}
          hitSlop={theme.space.sm}
          testID={action.testID}
          style={[
            styles.side,
            styles.right,
            { minWidth: theme.size.minTapTarget, opacity: action.disabled ? 0.4 : 1 },
          ]}
        >
          <AppText color="accentText" maxFontSizeMultiplier={barMaxFontSizeMultiplier}>
            {action.label}
          </AppText>
        </Pressable>
      ) : (
        <View style={[styles.side, { minWidth: theme.size.minTapTarget }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' },
  side: { justifyContent: 'center', alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});
