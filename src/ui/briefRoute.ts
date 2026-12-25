/** Different each time, so that a Brief already open scrolls again. */
let opened = 0;

/** Opens a Friend's Brief at its Important dates. */
export function briefDatesRoute({ id, name }: { readonly id: string; readonly name: string }) {
  opened += 1;
  return {
    pathname: '/friend/[id]' as const,
    params: { id, name, scrollToDates: String(opened) },
  };
}
