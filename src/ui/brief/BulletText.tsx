import { bulletSegments } from '@/domain/bulletText';
import type { ColorTokens } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';

interface BulletTextProps {
  text: string;
  color?: keyof ColorTokens;
  struck?: boolean;
}

/** A Bullet's text as read: fixed Tags hidden, free-form Tags tinted. Never truncated. */
export function BulletText({ text, color = 'text', struck = false }: BulletTextProps) {
  return (
    <AppText color={color} style={struck ? { textDecorationLine: 'line-through' } : null}>
      {bulletSegments(text).map((segment, i) =>
        segment.isTag && color === 'text' ? (
          <AppText key={i} color="tagText">
            {segment.text}
          </AppText>
        ) : (
          segment.text
        ),
      )}
    </AppText>
  );
}
