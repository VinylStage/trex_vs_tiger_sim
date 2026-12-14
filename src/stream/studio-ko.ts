/* Korean studio entry (studio/index.html): register its words, then start (#314). */
import { registerKo } from '../i18n/boot-ko.ts';
import { startStudio } from './studio.ts';

registerKo();
startStudio();
