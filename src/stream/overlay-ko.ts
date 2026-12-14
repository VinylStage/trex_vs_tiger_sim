/* Korean broadcast view entry (overlay/index.html): register its words, then start (#313). */
import { registerKo } from '../i18n/boot-ko.ts';
import { startOverlay } from './overlay.ts';

registerKo();
startOverlay();
