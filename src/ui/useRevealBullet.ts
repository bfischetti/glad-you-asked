import { useRef, type ComponentRef } from 'react';
import { Platform, type LayoutChangeEvent, type ScrollView } from 'react-native';

interface Span {
  readonly top: number;
  readonly height: number;
}

/**
 * Where to scroll so all of `item` shows, moving as little as possible; null if it does.
 * One taller than the view shows its end if the cursor is there; otherwise it stays put.
 */
export function offsetToReveal(item: Span, view: Span, cursorAtEnd: boolean): number | null {
  if (item.height > view.height && !cursorAtEnd) return null;
  const bottom = item.top + item.height;
  if (bottom > view.top + view.height) return bottom - view.height;
  if (item.top < view.top && item.height <= view.height) return item.top;
  return null;
}

/**
 * Keeps the Bullet being typed in view. Android does this by itself; iOS doesn't know that
 * the bar and the keyboard cover the end of the list.
 */
export function useRevealBullet() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const view = useRef<Span>({ top: 0, height: 0 });
  const listTop = useRef(0);
  const bullets = useRef<(Span | undefined)[]>([]);

  const reveal = (index: number, cursorAtEnd: boolean) => {
    const bullet = bullets.current[index];
    if (Platform.OS !== 'ios' || !bullet || view.current.height === 0) return;
    const y = offsetToReveal(
      { top: listTop.current + bullet.top, height: bullet.height },
      view.current,
      cursorAtEnd,
    );
    if (y === null) return;
    view.current = { ...view.current, top: y };
    scroll.current?.scrollTo({ y, animated: true });
  };

  const span = ({ nativeEvent: { layout } }: LayoutChangeEvent): Span => ({
    top: layout.y,
    height: layout.height,
  });

  return {
    scroll,
    reveal,
    onScroll: (y: number) => {
      view.current = { ...view.current, top: y };
    },
    onViewLayout: (event: LayoutChangeEvent) => {
      view.current = { ...view.current, height: span(event).height };
    },
    onListLayout: (event: LayoutChangeEvent) => {
      listTop.current = span(event).top;
    },
    onBulletLayout: (index: number, event: LayoutChangeEvent) => {
      bullets.current[index] = span(event);
    },
  };
}
