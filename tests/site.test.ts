import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DICTIONARIES } from '../src/i18n/dictionaries';
import { renderSiteFooter, SITE_FOOTER_PLACEHOLDER } from '../src/pages/site-footer';
import { escapeHtml } from '../src/seo/html';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { LEGACY_STORAGE_KEYS, dropLegacyStorage } from '../src/pages/legacy-storage';
import {
  BLOG_URL,
  CONTENT_PAGES,
  FOOTER_LINKS,
  LEARN_CHILDREN,
  LINKTREE_URL,
  NAV_GROUPS,
  NAV_PAGES,
  REPO_URL,
  SITE_ORIGIN,
  canonicalUrl,
  counterpartPath,
  footerHref,
  pageLang,
  pagePath,
  parsePagePath,
  playPageLang,
  playPagePath,
  switchedAppUrl,
  breadcrumbTrail,
} from '../src/pages/routes';
import { LANGS } from '../src/ui/i18n';
import { NAV_LABEL_KEYS, footerItems, relocalizeLinks, siteNavItems } from '../src/ui/site-nav';
import {
  APP_LOGO_PLACEHOLDER,
  SITE_HEADER_PLACEHOLDER,
  SITE_LOGO,
  expandSiteHeader,
  headerRouteOf,
  logoAttrs,
  renderAppLogo,
  renderSiteHeader,
} from '../src/pages/site-header';
import { entriesForBranch, findHtmlEntries, PREVIEW_ONLY_ENTRIES, siteHeader } from '../vite.pages';
import { NAV_CUP, cupNavHref } from '../src/pages/site-shell';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

describe('page routes', () => {
  it('maps pages to Korean and English paths', () => {
    expect(pagePath('simulator', 'ko')).toBe('/');
    expect(pagePath('simulator', 'en')).toBe('/en/');
    expect(pagePath('guide', 'ko')).toBe('/guide/');
    expect(pagePath('guide', 'en')).toBe('/en/guide/');
    expect(pagePath('license', 'en')).toBe('/en/license/');
    expect(canonicalUrl('privacy', 'en')).toBe(`${SITE_ORIGIN}/en/privacy/`);
    expect(canonicalUrl('simulator', 'en')).toBe(`${SITE_ORIGIN}/en/`);
  });

  it('parses every form Pages serves or redirects', () => {
    for (const p of ['/', '/index.html']) {
      expect(parsePagePath(p)).toEqual({ page: 'simulator', lang: 'ko' });
    }
    for (const p of ['/en', '/en/', '/en/index.html']) {
      expect(parsePagePath(p)).toEqual({ page: 'simulator', lang: 'en' });
    }
    for (const p of ['/model', '/model/', '/model/index.html']) {
      expect(parsePagePath(p)).toEqual({ page: 'model', lang: 'ko' });
    }
    for (const p of ['/en/model', '/en/model/', '/en/model/index.html']) {
      expect(parsePagePath(p)).toEqual({ page: 'model', lang: 'en' });
    }
    expect(parsePagePath('/license/')).toEqual({ page: 'license', lang: 'ko' });
  });

  it('rejects unknown paths', () => {
    for (const p of [
      '/nope/',
      '/en/nope/',
      '/en/en/',
      '/en/en/guide/',
      '/guide/extra/',
      '/assets/x.js',
      '/ko/',
      '/reset/',
    ]) {
      expect(parsePagePath(p), p).toBeNull();
    }
  });

  it('round-trips every page, the simulator included, through its counterpart', () => {
    for (const page of ['simulator', ...CONTENT_PAGES] as const) {
      expect(counterpartPath(pagePath(page, 'ko'))).toBe(pagePath(page, 'en'));
      expect(counterpartPath(pagePath(page, 'en'))).toBe(pagePath(page, 'ko'));
    }
    expect(counterpartPath('/')).toBe('/en/');
    expect(counterpartPath('/en/index.html')).toBe('/');
    expect(counterpartPath('/nope/')).toBeNull();
  });
});

describe('language from the URL', () => {
  it('takes the language from the path of a known page', () => {
    expect(pageLang('/', 'en')).toBe('ko');
    expect(pageLang('/index.html', '')).toBe('ko');
    expect(pageLang('/en/', 'ko')).toBe('en');
    expect(pageLang('/en', '')).toBe('en');
    expect(pageLang('/en/index.html', '')).toBe('en');
    expect(pageLang('/en/guide/', 'ko')).toBe('en');
  });

  it('falls back to <html lang>, then Korean, for unknown paths', () => {
    expect(pageLang('/preview/sub/', 'en')).toBe('en');
    expect(pageLang('/preview/sub/', 'en-US')).toBe('en');
    expect(pageLang('/preview/sub/', 'ko')).toBe('ko');
    expect(pageLang('/preview/sub/', '')).toBe('ko');
    expect(pageLang('/preview/sub/', 'de')).toBe('ko');
  });

  it('switches the app URL in place, keeping the query and the fragment', () => {
    expect(switchedAppUrl('en', '', '')).toBe('/en/play/');
    expect(switchedAppUrl('ko', '', '')).toBe('/play/');
    expect(switchedAppUrl('en', '', '#s=abc')).toBe('/en/play/#s=abc');
    expect(switchedAppUrl('ko', '?tour=1', '#s=abc')).toBe('/play/?tour=1#s=abc');
    expect(switchedAppUrl('en', '?a=1&b=2', '#x')).toBe('/en/play/?a=1&b=2#x');
    expect(switchedAppUrl('en', '?', '#')).toBe('/en/play/');
  });

  it('reads the language of the play page from its path', () => {
    for (const p of ['/play/', '/play', '/play/index.html']) {
      expect(playPageLang(p), p).toBe('ko');
      expect(pageLang(p, 'en'), p).toBe('ko');
    }
    for (const p of ['/en/play/', '/en/play', '/en/play/index.html']) {
      expect(playPageLang(p), p).toBe('en');
      expect(pageLang(p, 'ko'), p).toBe('en');
    }
    for (const p of ['/', '/en/', '/playground/', '/en/play/x/', '/r/']) {
      expect(playPageLang(p), p).toBeNull();
    }
    expect(playPagePath('ko')).toBe('/play/');
    expect(playPagePath('en')).toBe('/en/play/');
    // The play page is not an indexable page: no PageId, so no sitemap entry or nav item.
    expect(parsePagePath('/play/')).toBeNull();
    expect(parsePagePath('/en/play/')).toBeNull();
  });
});

describe('site navigation', () => {
  it('links the simulator and every nav page in each language', () => {
    for (const lang of LANGS) {
      const items = siteNavItems(lang, 'model');
      // The Animal Cup follows the play group (#340, audit F-13).
      expect(items.map((i) => i.page)).toEqual(['simulator', NAV_CUP, ...NAV_PAGES.slice(1)]);
      for (const item of items) {
        if (item.page === NAV_CUP) {
          expect(item.href).toBe(cupNavHref(lang));
          expect(item.label).toBe(DICTIONARIES[lang]['nav.cup']);
          expect(item.current).toBe(false);
          continue;
        }
        expect(item.href).toBe(pagePath(item.page, lang));
        expect(item.label).toBe(DICTIONARIES[lang][NAV_LABEL_KEYS[item.page]]);
        expect(item.current).toBe(item.page === 'model');
      }
    }
  });

  it('links the simulator in the language being read', () => {
    expect(siteNavItems('en')[0]).toMatchObject({ page: 'simulator', href: '/en/' });
    expect(siteNavItems('ko')[0]).toMatchObject({ page: 'simulator', href: '/' });
  });

  it('marks the simulator as current by default', () => {
    expect(
      siteNavItems('en')
        .filter((i) => i.current)
        .map((i) => i.page),
    ).toEqual(['simulator']);
  });
});

describe('site navigation groups (RENEWAL §3.1)', () => {
  it('has a Play group with the lobby and a Learn group with the hub and its children', () => {
    expect(NAV_GROUPS.map((g) => [g.id, [...g.pages]])).toEqual([
      ['play', ['simulator']],
      ['learn', ['learn', 'guide', 'model', 'parameters', 'species']],
    ]);
    expect(NAV_PAGES).toEqual(NAV_GROUPS.flatMap((g) => g.pages));
    expect(LEARN_CHILDREN).toEqual(['guide', 'model', 'parameters', 'species']);
  });

  it('marks each group head and gives every item its group', () => {
    const items = siteNavItems('ko', 'species');
    expect(items.filter((i) => i.head).map((i) => i.page)).toEqual(['simulator', NAV_CUP, 'learn']);
    expect(items.map((i) => i.group)).toEqual([
      'play',
      NAV_CUP,
      'learn',
      'learn',
      'learn',
      'learn',
      'learn',
    ]);
    expect(items.filter((i) => i.current).map((i) => i.page)).toEqual(['species']);
  });

  it('renders the groups as nested lists, links in header (focus) order', () => {
    const html = renderSiteHeader('en', 'model');
    expect(html).toContain('<li class="site-nav-group" data-group="play">');
    expect(html).toContain('<li class="site-nav-group" data-group="learn">');
    expect(html).toContain(
      '<a class="site-nav-link site-nav-head" href="/en/learn/" data-page="learn">Learn</a>',
    );
    expect(html).toContain('<ul class="site-nav-sub" aria-label="Learn">');
    const order = [...html.matchAll(/data-page="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(['simulator', NAV_CUP, ...NAV_PAGES.slice(1)]);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain(
      `<a class="site-nav-link site-nav-head" href="/en/play/#cup=play" data-page="${NAV_CUP}">Animal Cup</a>`,
    );
  });

  it('marks the section of a page outside the nav (#340)', () => {
    const play = siteNavItems('ko', null, 'play');
    expect(play.filter((i) => i.section).map((i) => i.page)).toEqual(['simulator']);
    expect(play.some((i) => i.current)).toBe(false);
    const cup = siteNavItems('ko', null, NAV_CUP);
    expect(cup.filter((i) => i.section).map((i) => i.page)).toEqual([NAV_CUP]);
    const html = renderSiteHeader('ko', null, 'play');
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html).toContain('href="/" data-page="simulator" aria-current="true"');
    expect(html).not.toContain('aria-current="page"');
  });

  it('puts the learn hub between home and its children in the breadcrumb trail', () => {
    for (const p of LEARN_CHILDREN) {
      expect(breadcrumbTrail(p as Exclude<typeof p, 'simulator'>)).toEqual([
        'simulator',
        'learn',
        p,
      ]);
    }
    expect(breadcrumbTrail('learn')).toEqual(['simulator', 'learn']);
    expect(breadcrumbTrail('about')).toEqual(['simulator', 'about']);
    expect(breadcrumbTrail('patch-notes')).toEqual(['simulator', 'patch-notes']);
  });
});

describe('site footer', () => {
  it('links about, patch notes, privacy, license, the source code, the blog and Linktree', () => {
    expect(FOOTER_LINKS.map((l) => l.id)).toEqual([
      'about',
      'patch-notes',
      'privacy',
      'license',
      'source',
      'blog',
      'linktree',
    ]);
    expect(footerItems('ko').map((i) => i.href)).toEqual([
      '/about/',
      '/patch-notes/',
      '/privacy/',
      '/license/',
      REPO_URL,
      BLOG_URL,
      LINKTREE_URL,
    ]);
    expect(footerItems('en').map((i) => i.href)).toEqual([
      '/en/about/',
      '/en/patch-notes/',
      '/en/privacy/',
      '/en/license/',
      REPO_URL,
      BLOG_URL,
      LINKTREE_URL,
    ]);
  });

  it('marks the owner’s own profiles with rel="me"', () => {
    const rel = Object.fromEntries(FOOTER_LINKS.map((l) => [l.id, l.rel ?? null]));
    expect(rel).toEqual({
      about: null,
      'patch-notes': null,
      privacy: null,
      license: null,
      source: 'noopener',
      blog: 'me noopener',
      linktree: 'me noopener',
    });
    expect(BLOG_URL).toBe('https://vinylims.com');
    expect(LINKTREE_URL).toBe('https://link.vinylims.com');
  });

  it('labels every link in both languages from the dictionaries', () => {
    for (const lang of LANGS) {
      for (const [i, item] of footerItems(lang).entries()) {
        const link = FOOTER_LINKS[i];
        expect(link).toBeDefined();
        if (!link) continue;
        expect(item.label).toBe(DICTIONARIES[lang][link.label]);
        expect(item.href).toBe(footerHref(link, lang));
      }
    }
  });
});

describe('relocalizeLinks', () => {
  /** Just enough of an anchor element for relocalizeLinks. */
  class FakeAnchor {
    readonly attrs = new Map<string, string>();
    constructor(
      readonly dataset: Record<string, string>,
      private readonly inNav = false,
    ) {}
    closest(sel: string): object | null {
      return sel === '.site-nav' && this.inNav ? {} : null;
    }
    setAttribute(name: string, value: string): void {
      this.attrs.set(name, value);
    }
  }

  it('points page links at the other language and keeps their suffix', () => {
    const guide = new FakeAnchor({ page: 'guide' });
    const model = new FakeAnchor({ page: 'model', hrefSuffix: '#results' });
    const tour = new FakeAnchor({ page: 'simulator', hrefSuffix: '?tour=1' });
    const nav = new FakeAnchor({ page: 'about' }, true);
    const bogus = new FakeAnchor({ page: 'nope' });
    const all = [guide, model, tour, nav, bogus];
    const root = { querySelectorAll: () => all } as unknown as ParentNode;

    relocalizeLinks(root, 'en');
    expect(guide.attrs.get('href')).toBe('/en/guide/');
    expect(model.attrs.get('href')).toBe('/en/model/#results');
    expect(tour.attrs.get('href')).toBe('/en/?tour=1');
    expect(nav.attrs.has('href')).toBe(false);
    expect(bogus.attrs.has('href')).toBe(false);

    relocalizeLinks(root, 'ko');
    expect(tour.attrs.get('href')).toBe('/?tour=1');
    expect(model.attrs.get('href')).toBe('/model/#results');
  });
});

describe('findHtmlEntries', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'html-entries-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  const touch = (rel: string): void => {
    const file = join(tmp, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '<!doctype html>');
  };

  it('finds nested index.html files and skips ignored directories', () => {
    for (const rel of [
      'index.html',
      'guide/index.html',
      'en/guide/index.html',
      'en/guide/notes.html',
      'node_modules/pkg/index.html',
      'dist/index.html',
      'coverage/index.html',
      'public/index.html',
      '.claude/worktrees/x/index.html',
      '.git/index.html',
    ]) {
      touch(rel);
    }
    expect(findHtmlEntries(tmp)).toEqual({
      index: join(tmp, 'index.html'),
      guide: join(tmp, 'guide/index.html'),
      'en-guide': join(tmp, 'en/guide/index.html'),
    });
  });

  it('adds 404.html files, keyed by directory, next to the pages of the same directory', () => {
    for (const rel of [
      '404.html',
      'en/404.html',
      'en/index.html',
      'public/404.html',
      'x/400.html',
    ]) {
      touch(rel);
    }
    const entries = findHtmlEntries(tmp);
    expect(entries['404']).toBe(join(tmp, '404.html'));
    expect(entries['en-404']).toBe(join(tmp, 'en/404.html'));
    expect(entries['en']).toBe(join(tmp, 'en/index.html'));
    expect(Object.values(entries)).not.toContain(join(tmp, 'public/404.html'));
    expect(Object.values(entries)).not.toContain(join(tmp, 'x/400.html'));
    expect(Object.keys(entries)).toEqual([...Object.keys(entries)].sort());
  });

  it('discovers both app entries and every content page of this repository', () => {
    const entries = findHtmlEntries(ROOT);
    expect(entries['index']).toBe(join(ROOT, 'index.html'));
    expect(entries['en']).toBe(join(ROOT, 'en', 'index.html'));
    for (const page of CONTENT_PAGES) {
      expect(entries[page]).toBe(join(ROOT, page, 'index.html'));
      expect(entries[`en-${page}`]).toBe(join(ROOT, 'en', page, 'index.html'));
    }
    expect(entries['404']).toBe(join(ROOT, '404.html'));
    expect(entries['en-404']).toBe(join(ROOT, 'en', '404.html'));
  });
});

describe('entriesForBranch (#391)', () => {
  const entries = findHtmlEntries(ROOT);

  it('names only pages that exist', () => {
    for (const key of PREVIEW_ONLY_ENTRIES) expect(entries).toHaveProperty(key);
  });

  it('leaves the streamer pages out of the production build only', () => {
    const production = entriesForBranch(entries, 'main');
    expect(Object.keys(production).sort()).toEqual(
      Object.keys(entries)
        .filter((k) => !PREVIEW_ONLY_ENTRIES.has(k))
        .sort(),
    );
    expect(production).toHaveProperty('index');
    expect(production).toHaveProperty('404');
    expect(entriesForBranch(entries, 'fix/391-stream-pages-off-production')).toEqual(entries);
    expect(entriesForBranch(entries, undefined)).toEqual(entries);
  });
});

describe('legacy storage cleanup', () => {
  it('deletes the language key v0.1.0 stored, and only that', () => {
    expect(LEGACY_STORAGE_KEYS).toEqual(['trexsim.lang']);
    const removed: string[] = [];
    dropLegacyStorage({ removeItem: (k) => removed.push(k) });
    expect(removed).toEqual(['trexsim.lang']);
  });

  it('never throws when storage is missing or blocked', () => {
    expect(() => dropLegacyStorage(null)).not.toThrow();
    expect(() =>
      dropLegacyStorage({
        removeItem: () => {
          throw new Error('SecurityError');
        },
      }),
    ).not.toThrow();
  });
});

describe('shared site header (src/pages/site-header.ts)', () => {
  it('uses the owner-chosen header logo, at the app and page sizes', () => {
    expect(SITE_LOGO.src).toBe('/header-logo.svg');
    expect(logoAttrs('app')).toEqual({ src: SITE_LOGO.src, alt: '', width: '40', height: '40' });
    expect(logoAttrs('page')).toEqual({ src: SITE_LOGO.src, alt: '', width: '32', height: '32' });
    expect(renderAppLogo()).toBe(
      '<img class="logo" src="/header-logo.svg" alt="" width="40" height="40" />',
    );
  });

  it('renders logo, brand, nav and the counterpart language link', () => {
    const html = renderSiteHeader('en', 'guide');
    expect(html).toMatch(/^<header class="site-header">[\s\S]*<\/header>$/);
    expect(html).toContain('<a class="site-brand" href="/en/">');
    expect(html).toContain('<img src="/header-logo.svg" alt="" width="32" height="32" />');
    expect(html).toContain(`<span>${DICTIONARIES.en['app.shortTitle']}</span>`);
    expect(html).toContain(
      '<a class="site-nav-link" href="/en/guide/" data-page="guide" aria-current="page">Guide</a>',
    );
    expect(html).toContain(
      '<a class="lang-switch" href="/guide/" hreflang="ko" lang="ko" data-lang-switch>한국어</a>',
    );
    for (const item of siteNavItems('en', 'guide')) expect(html).toContain(`href="${item.href}"`);
  });

  it('marks nothing current on a 404 and links the other language’s simulator', () => {
    const html = renderSiteHeader('ko', null);
    expect(html).not.toContain('aria-current');
    expect(html).toContain('<a class="lang-switch" href="/en/" hreflang="en" lang="en"');
  });

  it('resolves the route of every page source Vite reports', () => {
    expect(headerRouteOf('/guide/index.html')).toEqual({ page: 'guide', lang: 'ko' });
    expect(headerRouteOf('/en/license/index.html')).toEqual({ page: 'license', lang: 'en' });
    expect(headerRouteOf('/index.html')).toEqual({ page: 'simulator', lang: 'ko' });
    expect(headerRouteOf('/en/index.html')).toEqual({ page: 'simulator', lang: 'en' });
    expect(headerRouteOf('/en/')).toEqual({ page: 'simulator', lang: 'en' });
    expect(headerRouteOf('/play/index.html')).toEqual({ page: 'play', lang: 'ko' });
    expect(headerRouteOf('/en/play/index.html')).toEqual({ page: 'play', lang: 'en' });
    expect(headerRouteOf('/404.html')).toEqual({ page: null, lang: 'ko' });
    expect(headerRouteOf('/en/404.html')).toEqual({ page: null, lang: 'en' });
    expect(headerRouteOf('/reset/index.html')).toBeNull();
  });

  it('fills the placeholders and refuses ones that do not fit the page', () => {
    const page = `<body>${SITE_HEADER_PLACEHOLDER}<main></main></body>`;
    expect(expandSiteHeader(page, { page: 'about', lang: 'ko' }, 'x')).toBe(
      `<body>${renderSiteHeader('ko', 'about')}<main></main></body>`,
    );
    const app = `<div class="brand">${APP_LOGO_PLACEHOLDER}<h1>t</h1></div>`;
    expect(expandSiteHeader(app, { page: 'play', lang: 'en' }, 'x')).toContain(renderAppLogo());
    // The lobby (`simulator`) has the site header like a content page.
    expect(expandSiteHeader(page, { page: 'simulator', lang: 'ko' }, 'x')).toBe(
      `<body>${renderSiteHeader('ko', 'simulator')}<main></main></body>`,
    );
    expect(expandSiteHeader('<p>reset</p>', null, 'x')).toBe('<p>reset</p>');
    expect(() => expandSiteHeader(page, null, 'x')).toThrow(/no known route/);
    expect(() => expandSiteHeader(page, { page: 'play', lang: 'ko' }, 'x')).toThrow();
    expect(() => expandSiteHeader(app, { page: 'guide', lang: 'ko' }, 'x')).toThrow();
    expect(() => expandSiteHeader(app, { page: 'simulator', lang: 'ko' }, 'x')).toThrow();
  });

  it('is applied by the Vite plugin before Vite’s own HTML processing, in dev too', () => {
    const plugin = siteHeader();
    expect(plugin.apply).toBeUndefined();
    const hook = plugin.transformIndexHtml as {
      order: string;
      handler: (html: string, ctx: { path: string }) => string;
    };
    expect(hook.order).toBe('pre');
    expect(hook.handler(`<body>${SITE_HEADER_PLACEHOLDER}</body>`, { path: '/en/404.html' })).toBe(
      `<body>${renderSiteHeader('en', null)}</body>`,
    );
  });
});

describe('site footer sources (#64)', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  // The utility pages /reset/, /reset/run/ (#333) and /bench/ (#191) and the streamer mode pages
  // /overlay/ (#313) and /studio/ (#314) have no footer.
  const sources = Object.values(findHtmlEntries(root)).filter(
    (f) => !/[/\\](?:reset|reset[/\\]run|bench|overlay|studio)[/\\]index\.html$/.test(f),
  );

  it.each(sources.map((f) => [f.slice(root.length)] as const))(
    '%s has the footer placeholder, not a hand-written footer',
    (rel) => {
      const html = readFileSync(join(root, rel), 'utf8');
      expect(html.split(SITE_FOOTER_PLACEHOLDER)).toHaveLength(2);
      expect(html).not.toContain('<footer');
    },
  );

  it.each(LANGS)('renders one %s footer from the dictionaries and FOOTER_LINKS', (lang) => {
    const html = renderSiteFooter(lang);
    expect(html.match(/<footer/g)).toHaveLength(1);
    for (const item of footerItems(lang)) {
      expect(html).toContain(`href="${item.href}"`);
      expect(html).toContain(`data-footer="${item.id}"`);
    }
    expect(html).toContain(escapeHtml(DICTIONARIES[lang]['footer.disclaimer']));
  });

  it('fills the footer through the same plugin pass as the header', () => {
    expect(
      expandSiteHeader(
        `<body>${SITE_FOOTER_PLACEHOLDER}</body>`,
        { lang: 'en', page: 'guide' },
        'x',
      ),
    ).toBe(`<body>${renderSiteFooter('en')}</body>`);
  });
});
