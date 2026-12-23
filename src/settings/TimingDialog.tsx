import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { NotificationTimings } from '@/db/settings';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { TimingChoices, timingFooters, type ChooseTiming, type TimingKind } from './TimingChoices';

/** Android's single-choice dialog. Choosing an option closes it. */
export function TimingDialog({
  kind,
  timings,
  onChoose,
  onClose,
}: {
  kind: TimingKind;
  timings: NotificationTimings | null;
  onChoose: ChooseTiming;
  onClose: () => void;
}) {
  const { colors, type, space, size, radius, elevation } = useTheme();
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.fill, { padding: space.xl }]}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
        />
        <View
          style={[
            styles.dialog,
            {
              maxWidth: size.maxContentWidth,
              paddingVertical: space.xl,
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
              elevation: elevation.overlay.elevation,
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            style={[
              type.heading,
              { color: colors.text, paddingHorizontal: space.xl, paddingBottom: space.lg },
            ]}
          >
            {t(`settings.${kind}.title`)}
          </Text>
          <ScrollView style={styles.shrink}>
            <TimingChoices
              kind={kind}
              timings={timings}
              onChoose={(chosenKind, timing) => {
                onChoose(chosenKind, timing);
                onClose();
              }}
            />
            {timingFooters(kind).map((footer) => (
              <Text
                key={footer}
                style={[
                  type.footnote,
                  {
                    color: colors.textSecondary,
                    paddingHorizontal: space.xl,
                    paddingTop: space.sm,
                  },
                ]}
              >
                {footer}
              </Text>
            ))}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            android_ripple={{ color: colors.surfacePressed }}
            style={[
              styles.cancel,
              {
                minHeight: size.buttonHeight,
                marginTop: space.sm,
                marginRight: space.md,
                paddingHorizontal: space.md,
              },
            ]}
          >
            <Text style={[type.label, { color: colors.accentText }]}>{t('common.cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center' },
  dialog: { width: '100%', maxHeight: '100%', alignSelf: 'center' },
  shrink: { flexGrow: 0, flexShrink: 1 },
  cancel: { alignSelf: 'flex-end', justifyContent: 'center' },
});
