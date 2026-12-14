/**
 * Serves illustrations painted at runtime.
 *
 * New books write their pictures to public/art/books/<id>/ and character
 * sheets to public/art/sheets/. In production `next start` only serves the
 * public/ files that existed at build time, so anything painted afterwards
 * would 404. Files that did exist at build time are still served by Next
 * directly; this route only sees the misses and reads them from disk.
 */
import { readFile } from 'fs/promises';
import { join, normalize, sep } from 'path';

const ROOT = join(process.cwd(), 'public', 'art');
const SERVED = new Set(['books', 'sheets']);
const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const type = TYPES[path.at(-1)?.split('.').pop()?.toLowerCase() ?? ''];
  const file = normalize(join(ROOT, ...path));
  if (!type || !SERVED.has(path[0]) || !file.startsWith(ROOT + sep)) {
    return new Response('Not found', { status: 404 });
  }
  try {
    const body = await readFile(file);
    return new Response(new Uint8Array(body), {
      headers: {
        'content-type': type,
        // Files are written once under a fresh id and never change.
        'cache-control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
