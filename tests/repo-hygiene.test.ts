import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * Stray files stay out of this public repository (CLAUDE.md "Keep stray files out", owner rule
 * 2026-12-14, after #356 committed twelve review screenshots to the root). Images, videos and
 * archives belong only in the served assets and in the audit evidence folder.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BINARY = /\.(png|jpe?g|gif|webp|avif|webm|mp4|mov|zip)$/i;
const ALLOWED = [/^public\//, /^docs\/audit\/evidence\/\d{4}-\d{2}-\d{2}\//];

describe('repository hygiene', () => {
  it('tracks images, videos and archives only in public/ and the audit evidence', () => {
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
      .split('\0')
      .filter((f) => BINARY.test(f));
    expect(tracked.filter((f) => !ALLOWED.some((re) => re.test(f)))).toEqual([]);
  });

  it('has no image, video or archive in the repository root', () => {
    const root = readdirSync(ROOT, { withFileTypes: true })
      .filter((e) => e.isFile() && BINARY.test(e.name))
      .map((e) => e.name);
    expect(root).toEqual([]);
  });
});
