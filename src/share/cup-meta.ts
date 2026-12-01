import type { Lang } from '../i18n/lang.ts';
import { cupFromQuery, decodeCup } from './cup-codec.ts';
import { sm } from './messages.ts';
import { cupTeamName, type ResultMeta } from './result-text.ts';

/*
 * Link preview of a cup result link, `/r/?c=` (#277): the champion, or how far the cup got. Kept
 * out of result-text.ts so the play page and the result page, which bundle that module, do not
 * load the cup model; only the Pages Function (src/share/result-function.ts) imports it.
 */

/** Meta of a cup result link (`?c=`, #277): the champion, or how far the cup got. */
export function cupMeta(text: string, lang: Lang): ResultMeta | null {
  const res = decodeCup(text);
  if (!res.ok) return null;
  const { spec, inputs, w } = res.payload;
  const champ = w[w.length - 1];
  const e = champ === null || champ === undefined ? undefined : spec.entries[champ];
  return {
    title: e
      ? sm(lang, 'meta.cupTitle', { name: cupTeamName(e.sp, e.n, lang) })
      : sm(lang, 'meta.cupTitleOpen', { done: inputs.length }),
    description: sm(lang, 'meta.cupDescription', {
      entrants: spec.entries.length,
      battles: inputs.length,
    }),
  };
}

/** The cup meta of a result query, or null when it holds no `c`. */
export function cupMetaOf(search: string, lang: Lang): ResultMeta | null {
  const text = cupFromQuery(search);
  return text === null ? null : cupMeta(text, lang);
}
