/** For tests: Google Drive's side of `driveBackupTarget`, in memory. */
export class FakeDrive {
  files: { id: string; name: string; bytes: Uint8Array<ArrayBuffer>; phone?: string }[] = [];
  /** Tokens that work. */
  valid = new Set(['token-1']);
  pageSize = 100;
  readonly requests: { method: string; url: string }[] = [];
  /** Answers the next request instead of Drive. */
  next: ((init: RequestInit) => Promise<Response>) | null = null;
  private lastId = 0;

  add(name: string, phone?: string, bytes = new Uint8Array([1])) {
    this.files.push({ id: `id/${++this.lastId}`, name, bytes, phone });
  }

  readonly fetch = (async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const url = new URL(input);
    this.requests.push({ method, url: input });
    if (this.next) {
      const answer = this.next;
      this.next = null;
      return answer(init);
    }
    const token = new Headers(init.headers).get('Authorization')?.replace('Bearer ', '') ?? '';
    if (!this.valid.has(token)) return problem(401, 'authError');

    if (method === 'POST' && url.pathname === '/upload/drive/v3/files') {
      const { name, parents, appProperties, bytes } = parse(init);
      if (parents?.[0] !== 'appDataFolder') return problem(403, 'insufficientFilePermissions');
      this.add(name, appProperties?.phone, bytes);
      return Response.json({ id: this.files.at(-1)!.id });
    }
    if (method === 'GET' && url.pathname === '/drive/v3/files') {
      // Without this, Drive looks in the owner's own files, which the app may not see.
      if (url.searchParams.get('spaces') !== 'appDataFolder') {
        return problem(403, 'insufficientFilePermissions');
      }
      const from = Number(url.searchParams.get('pageToken') ?? 0);
      const to = from + this.pageSize;
      return Response.json({
        files: this.files.slice(from, to).map(({ id, name, phone }) => ({
          id,
          name,
          ...(phone && { appProperties: { phone } }),
        })),
        ...(to < this.files.length && { nextPageToken: String(to) }),
      });
    }
    const id = decodeURIComponent(url.pathname.replace('/drive/v3/files/', ''));
    const file = this.files.find((candidate) => candidate.id === id);
    if (!file) return problem(404, 'notFound');
    if (method === 'DELETE') {
      this.files = this.files.filter((other) => other !== file);
      return new Response(null, { status: 204 });
    }
    if (url.searchParams.get('alt') !== 'media') return Response.json({ id, name: file.name });
    return new Response(file.bytes.slice());
  }) as typeof globalThis.fetch;
}

export const problem = (status: number, reason: string): Response =>
  Response.json({ error: { code: status, errors: [{ reason }] } }, { status });

/** Splits a multipart body at its boundary, byte by byte. */
function parse(init: RequestInit): {
  name: string;
  parents?: string[];
  appProperties?: { phone?: string };
  bytes: Uint8Array<ArrayBuffer>;
} {
  const type = new Headers(init.headers).get('Content-Type') ?? '';
  const boundary = /^multipart\/related; boundary=(.+)$/.exec(type)?.[1];
  if (boundary === undefined) throw new Error(`Not multipart: ${type}`);
  const body = Buffer.from(init.body as Uint8Array);
  const [, details, file] = split(body, `--${boundary}`);
  const content = (part: Buffer) => part.subarray(part.indexOf('\r\n\r\n') + 4, part.length - 2);
  return { ...JSON.parse(content(details!).toString()), bytes: new Uint8Array(content(file!)) };
}

function split(body: Buffer, mark: string): Buffer[] {
  const parts: Buffer[] = [];
  let from = 0;
  for (let at = body.indexOf(mark); at !== -1; at = body.indexOf(mark, from)) {
    parts.push(body.subarray(from, at));
    from = at + mark.length;
  }
  return parts;
}
