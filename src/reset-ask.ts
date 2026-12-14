import './reset.css';
import { hasSavedCup } from './ui/site-data';
import { resetCancelUrl, resetRunUrl } from './ui/version-model';

/*
 * `/reset/` asks before anything is cleared (#333). The page itself sends no Clear-Site-Data;
 * the confirm link leads to `/reset/run/`, which clears. Both links carry the query string
 * (return language) and the fragment (scenario), which plain HTML links cannot.
 */
const [run, back] = document.querySelectorAll<HTMLAnchorElement>('.reset-actions a');
if (run) run.href = resetRunUrl(location.search, location.hash);
if (back) back.href = resetCancelUrl(location.search, location.hash);

const warn = document.querySelector<HTMLElement>('.reset-warn');
if (warn) warn.hidden = !hasSavedCup();
