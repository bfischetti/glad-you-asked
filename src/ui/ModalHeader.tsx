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
  /** For a later step: "Back" on the left, and closing moves to the right. */
  onBack?: () => void;
  /** A text button on the right. */
  action?: { label: string; onPress: () => void; disabled?: boolean; testID?: string };
}

/** Modal top bar: "Cancel" text on iOS, a close icon on Android, optional centred title and action. */
export function ModalHeader({ title, titleA11y, onClose, onBack, action }: ModalHeaderProps) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { minHeight: theme.size.minTapTarget }]}>
      {onBack ? <BackButton onPress={onBack} /> : <CloseButton onPress={onClose} />}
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
      {onBack ? (
        <CloseButton onPress={onClose} right />
      ) : action ? (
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

function CloseButton({ onPress, right = false }: { onPress: () => void; right?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={Platform.OS === 'ios' ? undefined : t('common.close')}
      onPress={onPress}
      hitSlop={theme.space.sm}
      testID="modal-close"
      style={[styles.side, right && styles.right, { minWidth: theme.size.minTapTarget }]}
    >
      {Platform.OS === 'ios' ? (
        <AppText color="accentText" maxFontSizeMultiplier={barMaxFontSizeMultiplier}>
          {t('common.cancel')}
        </AppText>
      ) : (
        <Ionicons name="close" size={theme.size.icon} color={theme.colors.text} />
      )}
    </Pressable>
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const isIos = Platform.OS === 'ios';
  return (
    <Pressable
      accessibilityRole="button"
      // Without it, the icon's glyph becomes part of the name read out.
      accessibilityLabel={t('common.back')}
      onPress={onPress}
      hitSlop={theme.space.sm}
      testID="modal-back"
      style={[styles.side, styles.back, { minWidth: theme.size.minTapTarget }]}
    >
      <Ionicons
        name={isIos ? 'chevron-back' : 'arrow-back'}
        size={theme.size.icon}
        color={isIos ? theme.colors.accentText : theme.colors.text}
      />
      {isIos ? (
        <AppText color="accentText" maxFontSizeMultiplier={barMaxFontSizeMultiplier}>
          {t('common.back')}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' },
  side: { justifyContent: 'center', alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  back: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center' },
});
