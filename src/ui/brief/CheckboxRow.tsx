import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { spokenBulletText } from '@/domain/bulletText';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';

import { BulletText } from './BulletText';

interface CheckboxRowProps {
  text: string;
  kind: 'followup' | 'situation';
  checked: boolean;
  sensitive: boolean;
  /** An Open Follow-up older than 90 days. `date` is then read out with it. */
  faded?: { readonly date: string } | null;
  /** Second line: "12 Dec", "from 4 Jul" or "done 3 Jan". */
  detail?: string | null;
  /** Adds the kind's icon, and says it, where no heading does. */
  showKind?: boolean;
  onToggle: () => void;
  onLongPress?: () => void;
  testID?: string;
}

/** A tickable Follow-up or Situation; the whole row toggles (DESIGN §9 Checkbox row). */
export function CheckboxRow({
  text,
  kind,
  checked,
  sensitive,
  faded = null,
  detail,
  showKind = false,
  onToggle,
  onLongPress,
  testID,
}: CheckboxRowProps) {
  const theme = useTheme();
  const isFaded = faded !== null && !checked;
  const color = checked ? 'textSecondary' : isFaded ? 'textFaded' : 'text';

  let label = spokenBulletText(text);
  if (sensitive) label = t('brief.sensitiveA11y', { text: label });
  if (isFaded) label = t('brief.fadedA11y', { text: label, date: faded.date });

  if (showKind) {
    label = t(kind === 'followup' ? 'combined.followupA11y' : 'combined.situationA11y', {
      text: label,
    });
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onToggle}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: theme.size.minTapTarget,
          paddingVertical: theme.space.sm,
          gap: theme.space.md,
          backgroundColor: pressed ? theme.colors.surfacePressed : 'transparent',
        },
      ]}
    >
      {showKind ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ height: theme.size.checkbox, justifyContent: 'center' }}
        >
          <Ionicons
            name={kind === 'followup' ? 'chatbubble-ellipses-outline' : 'leaf-outline'}
            size={theme.size.iconSmall}
            color={theme.colors.textSecondary}
          />
        </View>
      ) : null}
      <View
        style={[
          styles.box,
          {
            width: theme.size.checkbox,
            height: theme.size.checkbox,
            borderRadius: theme.radius.sm,
            borderColor: checked ? theme.colors[kind] : theme.colors.borderStrong,
            backgroundColor: checked ? theme.colors[kind] : 'transparent',
          },
        ]}
      >
        {checked ? (
          <Ionicons name="checkmark" size={theme.size.iconSmall} color={theme.colors.onAccent} />
        ) : null}
      </View>
      {sensitive ? <SensitiveMarker /> : null}
      <View style={styles.text}>
        <BulletText text={text} color={color} struck={checked} />
        {detail ? (
          <AppText variant="footnote" color={isFaded ? 'textFaded' : 'textSecondary'}>
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** "Handle with care". The row's label says "Sensitive:", so the icon itself is silent. */
export function SensitiveMarker() {
  const theme = useTheme();
  return (
    <View
      testID="sensitive-marker"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: theme.size.checkbox, justifyContent: 'center' }}
    >
      <Ionicons
        name="hand-left-outline"
        size={theme.size.iconSmall}
        color={theme.colors.sensitive}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  box: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
});
