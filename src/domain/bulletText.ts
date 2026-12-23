import { isFixedTag, TAG_PATTERN } from './tags';

/** A stretch of a Bullet's text as shown when reading it. */
export interface BulletSegment {
  readonly text: string;
  /** A free-form Tag, with its `#`, as typed. */
  readonly isTag: boolean;
}

/**
 * A Bullet's text for reading: fixed Tags are left out (the checkbox, the section and the
 * Sensitive marker already say it) and free-form Tags are set apart. Text that is only
 * fixed Tags is returned as typed, so it never reads as blank.
 */
export function bulletSegments(source: string): BulletSegment[] {
  const text = source.normalize('NFC');
  const segments: BulletSegment[] = [];
  let plain = '';
  let end = 0;
  const flush = () => {
    if (plain !== '') segments.push({ text: plain, isTag: false });
    plain = '';
  };
  for (const match of text.matchAll(TAG_PATTERN)) {
    const tag = `#${match[1]}`;
    const start = match.index + match[0].length - tag.length;
    if (isFixedTag(match[1]!.toLowerCase())) {
      // The space before a hidden Tag goes with it.
      plain += text.slice(end, match.index);
    } else {
      plain += text.slice(end, start);
      if (segments.length === 0) plain = plain.trimStart();
      flush();
      segments.push({ text: tag, isTag: true });
    }
    end = match.index + match[0].length;
  }
  plain += text.slice(end);
  if (segments.length === 0) plain = plain.trimStart();
  flush();
  return segments.length > 0 ? segments : [{ text, isTag: false }];
}

/** The same text in one string, for screen readers. */
export function spokenBulletText(source: string): string {
  return bulletSegments(source)
    .map(({ text }) => text)
    .join('');
}
