/* English studio entry (en/studio/index.html): register its words, then start (#314). */
import { registerEn } from '../i18n/boot-en.ts';
import { startStudio } from './studio.ts';

registerEn();
startStudio();
