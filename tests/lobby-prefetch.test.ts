import { describe, expect, it } from 'vitest';
import { entryUrls, injectPrefetch, lobbyPrefetchUrls, type BundleItem } from '../vite.prefetch.ts';
import { prefetchPaths, prefetchPlay } from '../src/pages/play-prefetch';

const ROOT = '/repo';

const chunk = (
  fileName: string,
  imports: string[] = [],
  facade: string | null = null,
  css: string[] = [],
): BundleItem => ({
  type: 'chunk',
  fileName,
  facadeModuleId: facade,
  imports,
  viteMetadata: { importedCss: new Set(css) },
});

const bundle: Record<string, BundleItem> = {
  'assets/lobby.js': chunk('assets/lobby.js', ['assets/shared.js'], `${ROOT}/index.html`),
  'assets/play.js': chunk(
    'assets/play.js',
    ['assets/main.js', 'assets/shared.js'],
    `${ROOT}/play/index.html`,
  ),
  'assets/en-play.js': chunk('assets/en-play.js', ['assets/main.js'], `${ROOT}/en/play/index.html`),
  'assets/en-lobby.js': chunk('assets/en-lobby.js', [], `${ROOT}/en/index.html`),
  'assets/main.js': chunk('assets/main.js', ['assets/engine.js'], null, ['assets/main.css']),
  'assets/engine.js': chunk('assets/engine.js', ['assets/main.js']),
  'assets/shared.js': chunk('assets/shared.js', [], null, ['assets/shared.css']),
  'assets/sim.worker-abc_1.js': { type: 'asset', fileName: 'assets/sim.worker-abc_1.js' },
  'assets/bench.worker-x.js': { type: 'asset', fileName: 'assets/bench.worker-x.js' },
};

describe('lobby prefetch (#332)', () => {
  it('collects an entry, its static imports and their stylesheets once', () => {
    expect(entryUrls(bundle, `${ROOT}/play/index.html`)).toEqual([
      '/assets/play.js',
      '/assets/main.js',
      '/assets/main.css',
      '/assets/engine.js',
      '/assets/shared.js',
      '/assets/shared.css',
    ]);
  });

  it('matches the entry exactly, not by suffix', () => {
    expect(entryUrls(bundle, `${ROOT}/en/play/index.html`)[0]).toBe('/assets/en-play.js');
    expect(entryUrls(bundle, `${ROOT}/play/index.html`)[0]).toBe('/assets/play.js');
  });

  it('prefetches the play page of the lobby language without what the lobby loads itself', () => {
    expect(lobbyPrefetchUrls(bundle, ROOT, 'index.html')).toEqual([
      '/play/',
      '/assets/play.js',
      '/assets/main.js',
      '/assets/main.css',
      '/assets/engine.js',
      '/assets/sim.worker-abc_1.js',
    ]);
    expect(lobbyPrefetchUrls(bundle, ROOT, 'en/index.html')[0]).toBe('/en/play/');
  });

  it('leaves other pages alone', () => {
    expect(lobbyPrefetchUrls(bundle, ROOT, 'guide/index.html')).toEqual([]);
    expect(lobbyPrefetchUrls(bundle, ROOT, 'play/index.html')).toEqual([]);
    const html = '<html><head><title>x</title></head></html>';
    expect(injectPrefetch(html, [])).toBe(html);
  });

  it('writes the URLs into one meta before </head>', () => {
    const out = injectPrefetch('<head>\n  </head>', ['/play/', '/assets/a.js']);
    expect(out).toContain('<meta name="play-prefetch" content="/play/ /assets/a.js" />');
    expect(out.indexOf('/assets/a.js')).toBeLessThan(out.indexOf('</head>'));
  });

  it('keeps only root-absolute same-origin paths from the meta', () => {
    expect(
      prefetchPaths('/play/ /assets/a-B_1.js  https://x.test/a.js //x.test/b.js /a"b'),
    ).toEqual(['/play/', '/assets/a-B_1.js']);
  });

  it('appends one prefetch link per path, and none with Save-Data or without the meta', () => {
    const fakeDoc = (content: string | null) => {
      const added: { rel: string; href: string }[] = [];
      const doc = {
        querySelector: () => (content === null ? null : { content }),
        createElement: () => ({ rel: '', href: '' }),
        head: { append: (l: { rel: string; href: string }) => added.push(l) },
      } as unknown as Document;
      return { doc, added };
    };
    const a = fakeDoc('/play/ /assets/a.js');
    expect(prefetchPlay(a.doc, false)).toBe(2);
    expect(a.added).toEqual([
      { rel: 'prefetch', href: '/play/' },
      { rel: 'prefetch', href: '/assets/a.js' },
    ]);
    const b = fakeDoc('/play/');
    expect(prefetchPlay(b.doc, true)).toBe(0);
    expect(b.added).toEqual([]);
    expect(prefetchPlay(fakeDoc(null).doc, false)).toBe(0);
  });
});
