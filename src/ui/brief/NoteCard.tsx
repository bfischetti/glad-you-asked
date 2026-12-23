import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { ShownBullet, ShownNote } from '@/domain/brief';
import { spokenBulletText } from '@/domain/bulletText';
import { t } from '@/i18n';
import type { FormatContext } from '@/i18n/format';
import { doneLabel, noteHeading } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';

import { BulletText } from './BulletText';
import { CheckboxRow, SensitiveMarker } from './CheckboxRow';

interface NoteCardProps {
  note: ShownNote;
  formats: FormatContext;
  /** Set for a moment after a long-press on one of its open items. */
  highlighted: boolean;
  onSetDone: (bulletId: string, done: boolean) => void;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** One Note in full, Done items struck through. Its ⋯ menu (edit, delete) is #19. */
export function NoteCard({ note, formats, highlighted, onSetDone, onLayout }: NoteCardProps) {
  const theme = useTheme();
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
      <AppText variant="footnote" color="textSecondary">
        {noteHeading(note, formats)}
      </AppText>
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
  bullet: { flexDirection: 'row', alignItems: 'flex-start' },
  dot: { textAlign: 'center' },
  text: { flex: 1 },
});
