import type { Plugin } from 'vite';

/*
 * Lobby prefetch (#332, docs/PERFORMANCE.md#lobby-prefetch-332): the lobby pages list the
 * simulator page of their language, its modules and stylesheets, and the simulation worker in
 * `<meta name="play-prefetch">`; src/pages/play-prefetch.ts prefetches them after the lobby's
 * load event, so "시뮬레이터 시작" / "Start the simulator" opens from the cache.
 */

/** Lobby page (output path) → the simulator page it links to and that page's HTML entry. */
export const LOBBY_PLAY: Readonly<Record<string, { page: string; entry: string }>> = {
  'index.html': { page: '/play/', entry: 'play/index.html' },
  'en/index.html': { page: '/en/play/', entry: 'en/play/index.html' },
};

const WORKER_FILE = /^assets\/sim\.worker-[\w-]+\.js$/;

export interface BundleChunk {
  type: 'chunk';
  fileName: string;
  facadeModuleId: string | null;
  imports: readonly string[];
  viteMetadata?: { importedCss: ReadonlySet<string> };
}

export interface BundleAsset {
  type: 'asset';
  fileName: string;
}

export type BundleItem = BundleChunk | BundleAsset;

/**
 * Files an HTML entry loads, as root-absolute URLs: its chunk and the chunk's static imports,
 * their stylesheets, and with `worker` the simulation worker. `entryId` is the entry's module id
 * (the HTML file's absolute path, `/` separators).
 */
export function entryUrls(
  bundle: Readonly<Record<string, BundleItem>>,
  entryId: string,
  worker = false,
): string[] {
  const chunks = Object.values(bundle).filter((b): b is BundleChunk => b.type === 'chunk');
  const start = chunks.find((c) => c.facadeModuleId?.replaceAll('\\', '/') === entryId);
  if (!start) return [];
  const files: string[] = [];
  const seen = new Set<string>();
  const add = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    files.push(file);
  };
  const visit = (chunk: BundleChunk): void => {
    if (seen.has(chunk.fileName)) return;
    add(chunk.fileName);
    for (const css of chunk.viteMetadata?.importedCss ?? []) add(css);
    for (const id of chunk.imports) {
      const next = bundle[id];
      if (next?.type === 'chunk') visit(next);
    }
  };
  visit(start);
  if (worker)
    for (const b of Object.values(bundle)) if (WORKER_FILE.test(b.fileName)) add(b.fileName);
  return files.map((f) => `/${f}`);
}

/**
 * `html` with `<meta name="play-prefetch">` listing `urls` before `</head>`; src/pages/site.ts
 * turns it into prefetch links after the load event.
 */
export function injectPrefetch(html: string, urls: readonly string[]): string {
  if (urls.length === 0) return html;
  const meta = `    <meta name="play-prefetch" content="${urls.join(' ')}" />\n`;
  return html.replace('</head>', `${meta}  </head>`);
}

/**
 * Prefetch URLs for lobby page `file`: the simulator page, then the files it loads that the
 * lobby does not load itself.
 */
/**
 * Prefetch URLs for lobby page `file`: the simulator page, then the files it loads that the
 * lobby does not load itself.
 */
export function lobbyPrefetchUrls(
  bundle: Readonly<Record<string, BundleItem>>,
  root: string,
  file: string,
): string[] {
  const target = LOBBY_PLAY[file];
  if (!target) return [];
  const own = new Set(entryUrls(bundle, `${root}/${file}`));
  const play = entryUrls(bundle, `${root}/${target.entry}`, true);
  if (play.length === 0) return [];
  return [target.page, ...play.filter((u) => !own.has(u))];
}

export function lobbyPrefetch(): Plugin {
  let root = '';
  return {
    name: 'trexsim:lobby-prefetch',
    apply: 'build',
    configResolved(config) {
      root = config.root.replaceAll('\\', '/').replace(/\/$/, '');
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const file = ctx.path.replace(/^\//, '');
        const bundle = ctx.bundle as Record<string, BundleItem>;
        return injectPrefetch(html, lobbyPrefetchUrls(bundle, root, file));
      },
    },
  };
}
