import type { Dictionary } from '../i18n/ko.ts';
import type { Lang } from '../i18n/lang.ts';
import {
  NAV_GROUPS,
  NAV_LABEL_KEYS,
  pagePath,
  playPagePath,
  type NavGroup,
  type PageId,
} from './routes.ts';

/*
 * The parts of the site header that also run in the browser (the app's logo and site nav). Kept
 * apart from src/pages/site-header.ts, which renders the static header at build time with both
 * dictionaries, so the app bundle carries only its own language (#79).
 */

/**
 * The header logo of every page: the large brand mark (docs/BRANDING.md#assets).
 * The app header shows it at 40 px, the content-page header at 32 px; `alt` is empty because the
 * brand text or the app title sits next to it.
 */
export const SITE_LOGO = {
  src: '/header-logo.svg',
  alt: '',
  size: { app: 40, page: 32 },
} as const;

/** `<img>` attributes of the logo in the app header or the content-page header. */
export function logoAttrs(where: keyof typeof SITE_LOGO.size): Record<string, string> {
  const size = String(SITE_LOGO.size[where]);
  return { src: SITE_LOGO.src, alt: SITE_LOGO.alt, width: size, height: size };
}

/**
 * The Animal Cup's nav link (#340, audit F-13): not a page but a section of the play page, opened
 * by its `#cup=play` fragment (src/ui/link-route.ts `cupFragment`).
 */
export const NAV_CUP = 'cup';
export const NAV_CUP_LABEL_KEY = 'nav.cup';
export const cupNavHref = (lang: Lang): string => `${playPagePath(lang)}#cup=play`;

/** The site section a page belongs to without being a nav item: the play page and result pages. */
export type NavSection = 'play' | typeof NAV_CUP;

export interface SiteNavItem {
  page: PageId | typeof NAV_CUP;
  href: string;
  label: string;
  /** The link is the page shown (`aria-current="page"`). */
  current: boolean;
  /** The link is the section the page belongs to (`aria-current="true"`, #340). */
  section: boolean;
  /** The nav group the link belongs to (`NAV_GROUPS`, plus the cup's own). */
  group: NavGroup['id'] | typeof NAV_CUP;
  /** The group's landing page (its head link); false for the group's children. */
  head: boolean;
}

/** The `aria-current` value of a nav link, or null for none. */
export const navCurrent = (item: SiteNavItem): 'page' | 'true' | null =>
  item.current ? 'page' : item.section ? 'true' : null;

/**
 * Links of the shared site navigation in `lang` with labels from `words` (that language's
 * dictionary), `current` marked (null: none, e.g. a 404), in header order: each group's head,
 * then its children, with the Animal Cup after the play group. `section` marks the section of
 * a page that is no nav item: `play` the play link (the play page, result pages), `cup` the cup.
 */
export function navItems(
  lang: Lang,
  current: PageId | null,
  words: Pick<Dictionary, (typeof NAV_LABEL_KEYS)[PageId] | typeof NAV_CUP_LABEL_KEY>,
  section: NavSection | null = null,
): SiteNavItem[] {
  return NAV_GROUPS.flatMap((g) => {
    const items: SiteNavItem[] = g.pages.map((page, i) => ({
      page,
      href: pagePath(page, lang),
      label: words[NAV_LABEL_KEYS[page]],
      current: page === current,
      section: section === 'play' && page === 'simulator',
      group: g.id,
      head: i === 0,
    }));
    if (g.id !== 'play') return items;
    return [
      ...items,
      {
        page: NAV_CUP,
        href: cupNavHref(lang),
        label: words[NAV_CUP_LABEL_KEY],
        current: false,
        section: section === NAV_CUP,
        group: NAV_CUP,
        head: true,
      },
    ];
  });
}

/** The nav items split into their groups, in header order: `[head, children]` per group. */
export function navGroupsOf(items: readonly SiteNavItem[]): [SiteNavItem, SiteNavItem[]][] {
  const out: [SiteNavItem, SiteNavItem[]][] = [];
  for (const item of items) {
    const last = out.at(-1);
    if (item.head || !last) out.push([item, []]);
    else last[1].push(item);
  }
  return out;
}
