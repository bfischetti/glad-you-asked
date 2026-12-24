import { Children, Fragment, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

const isIos = Platform.OS === 'ios';

/** Icons in rows grow with the text beside them, up to twice their size. */
const MAX_ICON_SCALE = 2;

/** The note after an option's name stops here: one long word has to fit on a line. */
const MAX_NOTE_SCALE = 2;

/** In larger text an option can be taller than the screen, so its mark goes next to its name. */
const MARK_CENTRED_UP_TO = 1.3;

function useIconScale(): number {
  return Math.min(useWindowDimensions().fontScale, MAX_ICON_SCALE);
}

/**
 * Rows with a hairline between them on iOS. `Section` does this for its direct children; a
 * component that renders several rows needs its own.
 */
export function Rows({ children }: { children: ReactNode }) {
  const { colors, space } = useTheme();
  return Children.toArray(children).map((row, index) => (
    <Fragment key={index}>
      {isIos && index > 0 && (
        <View
          testID="row-separator"
          style={{
            height: StyleSheet.hairlineWidth,
            marginLeft: space.lg,
            backgroundColor: colors.border,
          }}
        />
      )}
      {row}
    </Fragment>
  ));
}

/** Rows under an optional header: an inset group on iOS, a Material list on Android. */
export function Section({
  title,
  footers = [],
  children,
}: {
  title?: string;
  footers?: readonly string[];
  children: ReactNode;
}) {
  const { colors, type, space, size, radius } = useTheme();
  const inset = { paddingHorizontal: size.screenPadding };
  return (
    <View style={{ marginTop: space.xl }}>
      {title !== undefined && (
        <Text
          accessibilityRole="header"
          style={[
            isIos ? type.footnote : type.label,
            inset,
            { marginBottom: space.sm },
            isIos
              ? { color: colors.textSecondary, marginHorizontal: space.lg, ...styles.caps }
              : { color: colors.accentText },
          ]}
        >
          {title}
        </Text>
      )}
      <View
        style={
          isIos && {
            marginHorizontal: size.screenPadding,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceMuted,
            overflow: 'hidden',
          }
        }
      >
        <Rows>{children}</Rows>
      </View>
      {footers.map((footer) => (
        <Text
          key={footer}
          style={[
            type.footnote,
            inset,
            { color: colors.textSecondary, marginTop: space.sm },
            isIos && { marginHorizontal: space.lg },
          ]}
        >
          {footer}
        </Text>
      ))}
    </View>
  );
}

/** A label and its value: beside it on iOS, below it on Android. Pressable with `onPress`. */
export function SettingRow({
  icon,
  label,
  value,
  onPress,
  labelA11y,
  opensScreen = true,
  busy = false,
  disabled = false,
  testID,
}: {
  icon?: ComponentProps<typeof Ionicons>['name'];
  label: string;
  /** Null while it isn't known yet; leave it out for a row that has none. */
  value?: string | null;
  onPress?: () => void;
  /** Spoken instead of the label and value. */
  labelA11y?: string;
  /** Shows a spinner in place of the value. */
  busy?: boolean;
  /** With a chevron on iOS. False for a row that acts where it is. */
  opensScreen?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, type, space, size } = useTheme();
  const iconScale = useIconScale();
  return (
    <Pressable
      accessible
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={
        labelA11y ?? (value == null ? label : t('settings.rowA11y', { label, value }))
      }
      accessibilityState={{ disabled, busy }}
      disabled={disabled || !onPress}
      onPress={onPress}
      android_ripple={{ color: colors.surfacePressed }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: isIos ? size.minTapTarget : size.rowMinHeight,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          gap: space.sm,
        },
        isIos && pressed && { backgroundColor: colors.surfacePressed },
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={size.icon * iconScale} color={colors.textSecondary} />
      ) : null}
      <View style={isIos ? [styles.iosContent, { columnGap: space.md }] : styles.fill}>
        <Text style={[type.body, { color: disabled ? colors.textSecondary : colors.text }]}>
          {label}
        </Text>
        {busy ? (
          <ActivityIndicator color={colors.textSecondary} style={styles.spinner} />
        ) : value === undefined ? null : (
          <Text style={[isIos ? type.body : type.callout, { color: colors.textSecondary }]}>
            {value}
          </Text>
        )}
      </View>
      {isIos && onPress && opensScreen && (
        <Ionicons
          name="chevron-forward"
          size={size.iconSmall * iconScale}
          color={colors.textSecondary}
        />
      )}
    </Pressable>
  );
}

/** A setting that is on or off; the whole row toggles it. `on` is null until it is known. */
export function SwitchRow({
  label,
  on,
  onToggle,
  testID,
}: {
  label: string;
  on: boolean | null;
  onToggle: () => void;
  testID?: string;
}) {
  const { colors, type, space, size } = useTheme();
  const { fontScale } = useWindowDimensions();
  const minHeight = isIos ? size.minTapTarget : size.rowMinHeight;
  // Centred on a label of one line; level with the first line of a longer one.
  const switchHeight = Math.max(minHeight - 2 * space.sm, type.body.lineHeight * fontScale);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on ?? undefined, disabled: on === null }}
      disabled={on === null}
      onPress={onToggle}
      android_ripple={{ color: colors.surfacePressed }}
      style={({ pressed }) => [
        styles.switchRow,
        {
          minHeight,
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          gap: space.md,
        },
        isIos && pressed && { backgroundColor: colors.surfacePressed },
      ]}
    >
      <Text style={[type.body, styles.fill, styles.switchLabel, { color: colors.text }]}>
        {label}
      </Text>
      {on === null ? null : (
        // The row takes the taps and speaks for it.
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID={testID && `${testID}-control`}
          style={[styles.switchControl, { height: switchHeight }]}
        >
          <Switch
            value={on}
            // Android's own colour for off almost disappears in dark.
            trackColor={{ true: colors.accent, ...(!isIos && { false: colors.borderStrong }) }}
            // iOS always has a white one.
            thumbColor={isIos || !on ? undefined : colors.switchThumb}
          />
        </View>
      )}
    </Pressable>
  );
}

/** One option of a single choice: a checkmark on iOS, a radio button on Android. */
export function ChoiceRow({
  label,
  labelNote,
  description,
  checked,
  disabled = false,
  onPress,
  testID,
}: {
  label: string;
  /** Follows the label, such as "(recommended)". */
  labelNote?: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { colors, type, space, size } = useTheme();
  const iconScale = useIconScale();
  const { fontScale } = useWindowDimensions();
  const name = labelNote ? `${label} ${labelNote}` : label;
  const nameColor = disabled ? colors.textSecondary : colors.text;
  // On lines of its own, or it would get the line height of the larger name.
  const noteBelow = labelNote !== undefined && fontScale > MAX_NOTE_SCALE;
  const noteScale = MAX_NOTE_SCALE / fontScale;
  const noteStyle = {
    fontSize: type.body.fontSize * noteScale,
    lineHeight: type.body.lineHeight * noteScale,
  };
  const markByName = fontScale > MARK_CENTRED_UP_TO;
  // As high as the first line of the name.
  const markStyle = markByName && [styles.mark, { height: type.body.lineHeight * fontScale }];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={
        description ? t('settings.rowA11y', { label: name, value: description }) : name
      }
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: colors.surfacePressed }}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: size.minTapTarget,
          paddingHorizontal: isIos ? space.lg : space.xl,
          paddingVertical: space.md,
          gap: space.lg,
        },
        markByName && styles.markByName,
        isIos && pressed && { backgroundColor: colors.surfacePressed },
      ]}
    >
      {!isIos && (
        <View testID={testID && `${testID}-mark`} style={markStyle}>
          <Ionicons
            name={checked ? 'radio-button-on' : 'radio-button-off'}
            size={size.icon * iconScale}
            color={disabled ? colors.border : checked ? colors.accent : colors.borderStrong}
          />
        </View>
      )}
      <View style={styles.fill}>
        <Text style={[type.body, { color: nameColor }]}>{noteBelow ? label : name}</Text>
        {noteBelow ? (
          <Text style={[type.body, noteStyle, { color: nameColor }]}>{labelNote}</Text>
        ) : null}
        {description ? (
          <Text style={[type.callout, { color: colors.textSecondary }]}>{description}</Text>
        ) : null}
      </View>
      {isIos && checked && (
        <View testID={testID && `${testID}-mark`} style={markStyle}>
          <Ionicons name="checkmark" size={size.icon * iconScale} color={colors.accent} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caps: { textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  mark: { justifyContent: 'center' },
  markByName: { alignItems: 'flex-start' },
  spinner: { alignSelf: isIos ? 'auto' : 'flex-start' },
  switchRow: { flexDirection: 'row', alignItems: 'flex-start' },
  switchLabel: { alignSelf: 'center' },
  switchControl: { justifyContent: 'center' },
  // Wraps the value under the label when they don't fit side by side.
  iosContent: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
