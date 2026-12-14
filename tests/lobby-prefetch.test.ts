import { describe, expect, it } from 'vitest';
import { entryUrls, injectPrefetch, lobbyPrefetchUrls, type BundleItem } from '../vite.prefetch.ts';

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

  it('writes one link per URL before </head>', () => {
    const out = injectPrefetch('<head>\n  </head>', ['/play/', '/assets/a.js']);
    expect(out).toContain('<link rel="prefetch" href="/play/" />');
    expect(out.indexOf('/assets/a.js')).toBeLessThan(out.indexOf('</head>'));
  });
});
