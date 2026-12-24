import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { ShownBullet, ShownNote } from '@/domain/brief';
import { spokenBulletText } from '@/domain/bulletText';
import { t } from '@/i18n';
import type { FormatContext } from '@/i18n/format';
import { doneLabel, noteHeading } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { useMenu } from '@/ui/useMenu';

import { BulletText } from './BulletText';
import { CheckboxRow, SensitiveMarker } from './CheckboxRow';

interface NoteCardProps {
  note: ShownNote;
  formats: FormatContext;
  /** Set for a moment after a long-press on one of its open items. */
  highlighted: boolean;
  onSetDone: (bulletId: string, done: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** One Note in full, Done items struck through, with a ⋯ menu. */
export function NoteCard({
  note,
  formats,
  highlighted,
  onSetDone,
  onEdit,
  onDelete,
  onLayout,
}: NoteCardProps) {
  const theme = useTheme();
  const heading = noteHeading(note, formats);
  const { open, menu } = useMenu(heading, [
    { label: t('brief.note.edit'), onPress: onEdit },
    { label: t('brief.note.delete'), destructive: true, onPress: onDelete },
  ]);
  return (
    <View
      testID={highlighted ? 'note-card-highlighted' : 'note-card'}
      onLayout={onLayout}
      style={{
        padding: theme.space.lg,
        gap: theme.space.xs,
        borderRadius: theme.radius.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: highlighted ? theme.colors.accent : theme.colors.border,
        backgroundColor: highlighted ? theme.colors.accentSoft : theme.colors.surface,
      }}
    >
      <View style={[styles.heading, { gap: theme.space.sm }]}>
        <AppText variant="footnote" color="textSecondary" style={styles.text}>
          {heading}
        </AppText>
        <Pressable
          testID={`note-more-${note.id}`}
          accessibilityRole="button"
          accessibilityLabel={t('brief.note.moreA11y', { note: heading })}
          onPress={({ nativeEvent }) => open(nativeEvent.pageY)}
          style={[
            styles.more,
            {
              width: theme.size.minTapTarget,
              height: theme.size.minTapTarget,
              // The icon lines up with the text; the tap area reaches into the padding.
              margin: -theme.space.md,
            },
          ]}
        >
          <Ionicons
            name={
              Platform.OS === 'ios' ? 'ellipsis-horizontal-circle-outline' : 'ellipsis-vertical'
            }
            size={theme.size.iconSmall}
            color={theme.colors.textSecondary}
          />
        </Pressable>
        {menu}
      </View>
      {note.bullets.map((bullet) =>
        bullet.kind === null ? (
          <PlainBullet key={bullet.id} bullet={bullet} />
        ) : (
          <CheckboxRow
            key={bullet.id}
            testID={`note-item-${bullet.id}`}
            text={bullet.text}
            kind={bullet.kind}
            checked={bullet.state === 'done'}
            sensitive={bullet.sensitive}
            detail={bullet.doneAt === null ? null : doneLabel(bullet.doneAt, formats)}
            onToggle={() => onSetDone(bullet.id, bullet.state !== 'done')}
          />
        ),
      )}
    </View>
  );
}

function PlainBullet({ bullet }: { bullet: ShownBullet }) {
  const theme = useTheme();
  const spoken = spokenBulletText(bullet.text);
  return (
    <View
      accessible
      accessibilityLabel={bullet.sensitive ? t('brief.sensitiveA11y', { text: spoken }) : spoken}
      style={[styles.bullet, { gap: theme.space.md, paddingVertical: theme.space.xs }]}
    >
      <AppText
        color="textSecondary"
        style={[styles.dot, { width: theme.size.checkbox }]}
        accessibilityElementsHidden
      >
        •
      </AppText>
      {bullet.sensitive ? <SensitiveMarker /> : null}
      <View style={styles.text}>
        <BulletText text={bullet.text} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center' },
  more: { alignItems: 'center', justifyContent: 'center' },
  bullet: { flexDirection: 'row', alignItems: 'flex-start' },
  dot: { textAlign: 'center' },
  text: { flex: 1 },
});
