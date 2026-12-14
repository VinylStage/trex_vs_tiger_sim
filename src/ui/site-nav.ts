import { FOOTER_LINKS, NAV_LABEL_KEYS, footerHref, pagePath, type PageId } from '../pages/routes';
import {
  navCurrent,
  navGroupsOf,
  navItems,
  type NavSection,
  type SiteNavItem,
} from '../pages/site-shell';
import { h } from './dom';
import { words, type Lang } from './i18n';
import './site-nav.css';

// The nav items come from the shared header module, so the app and the static pages agree.
export { NAV_LABEL_KEYS };
export type { SiteNavItem };

/** Links of the shared site navigation in `lang` (loaded), `current` and `section` marked. */
export function siteNavItems(
  lang: Lang,
  current: PageId | null = 'simulator',
  section: NavSection | null = null,
): SiteNavItem[] {
  return navItems(lang, current, words(lang), section);
}

/**
 * `<nav>` linking the simulator, the Animal Cup and the content pages for `lang`, with `current`
 * marked `aria-current="page"` (null marks none: the play page is not a nav item) and `section`
 * marked `aria-current="true"` (the play page marks `play`, or `cup` while the cup is open). Labels and hrefs depend on the language, so build a new nav (and
 * replace the old one) when the language changes. Markup matches the static pages: one
 * `li.site-nav-group[data-group]` per group holding its head link (`a.site-nav-link.site-nav-head`)
 * and a `ul.site-nav-sub` of its children (`a.site-nav-link`), every link with `data-page`.
 */
export function createSiteNav(
  lang: Lang,
  current: PageId | null = 'simulator',
  section: NavSection | null = null,
): HTMLElement {
  const link = (item: SiteNavItem): HTMLElement => {
    const a = h('a', {
      class: item.head ? 'site-nav-link site-nav-head' : 'site-nav-link',
      text: item.label,
      attrs: { href: item.href, 'data-page': item.page },
    });
    const cur = navCurrent(item);
    if (cur) a.setAttribute('aria-current', cur);
    return a;
  };
  const list = h('ul', { class: 'site-nav-list' });
  for (const [head, children] of navGroupsOf(siteNavItems(lang, current, section))) {
    const group = h(
      'li',
      { class: 'site-nav-group', attrs: { 'data-group': head.group } },
      link(head),
    );
    if (children.length > 0) {
      const sub = h('ul', { class: 'site-nav-sub', attrs: { 'aria-label': head.label } });
      for (const c of children) sub.append(h('li', {}, link(c)));
      group.append(sub);
    }
    list.append(group);
  }
  return h(
    'nav',
    { class: 'site-nav', attrs: { 'aria-label': words(lang)['nav.label'], lang } },
    list,
  );
}

export interface FooterItem {
  id: string;
  href: string;
  label: string;
  rel: string | null;
}

/** Links of the shared site footer in `lang` (same order, labels and rel as the static pages). */
export function footerItems(lang: Lang): FooterItem[] {
  return FOOTER_LINKS.map((link) => ({
    id: link.id,
    href: footerHref(link, lang),
    label: words(lang)[link.label],
    rel: link.rel ?? null,
  }));
}

/**
 * Rewrite the static footer's links (`ul.footer-links` inside `footer.site-footer`) for `lang`.
 * The list exists in the static HTML of every page; the app calls this after switching the
 * language in place. Markup: `ul.footer-links > li > a[data-footer]`.
 */
export function renderFooterLinks(list: HTMLElement, lang: Lang): void {
  const items = footerItems(lang).map((item) => {
    const attrs: Record<string, string> = { href: item.href, 'data-footer': item.id };
    if (item.rel) attrs['rel'] = item.rel;
    return h('li', {}, h('a', { text: item.label, attrs }));
  });
  list.replaceChildren(...items);
}

/**
 * Point every in-page link to a site page (`a[data-page]`, outside the rebuilt site nav) at its
 * `lang` version. An optional `data-href-suffix` (`?tour=1`, `#results`) is appended.
 */
export function relocalizeLinks(root: ParentNode, lang: Lang): void {
  for (const a of root.querySelectorAll<HTMLAnchorElement>('a[data-page]')) {
    if (a.closest('.site-nav')) continue;
    const page = a.dataset['page'];
    if (!isPageId(page)) continue;
    a.setAttribute('href', `${pagePath(page, lang)}${a.dataset['hrefSuffix'] ?? ''}`);
  }
}

const isPageId = (v: string | undefined): v is PageId =>
  v !== undefined && Object.hasOwn(NAV_LABEL_KEYS, v);
