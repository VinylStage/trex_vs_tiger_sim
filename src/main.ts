import './assets/fonts/pretendard-fallback.css';
import './ui/styles.css';
import pretendardCss from './assets/fonts/pretendard/pretendard-variable-dynamic-subset.css?url';
import { dropLegacyStorage } from './pages/legacy-storage';
import { startApp } from './ui/app';

/**
 * Load Pretendard after the first paint (#332). Its subsets competed with the app's
 * JavaScript for bandwidth and pushed the first render of /play/ past 2.5 s; text
 * paints in `Pretendard Fallback` until then.
 */
export function loadWebFont(): void {
  requestAnimationFrame(() => {
    setTimeout(() => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = pretendardCss;
      document.head.append(link);
    }, 0);
  });
}

/** Start the simulator; the page's entry (main-ko.ts / main-en.ts) registers its words first. */
export function start(): void {
  dropLegacyStorage();
  const root = document.getElementById('app');
  if (root) startApp(root);
  loadWebFont();
}
