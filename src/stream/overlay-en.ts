/* English broadcast view entry (en/overlay/index.html): register its words, then start (#313). */
import { registerEn } from '../i18n/boot-en.ts';
import { startOverlay } from './overlay.ts';

registerEn();
startOverlay();
