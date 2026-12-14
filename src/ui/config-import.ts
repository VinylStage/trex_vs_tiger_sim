import { parseConfigInput, type ParseError } from '../share/config-code';
import { sm } from '../share/messages';
import type { ScenarioConfig } from '../sim/config';
import type { FreeConfig } from '../sim/free/config';
import type { Lang } from '../i18n/lang';
import { freeInputModelNewer, parseFreeConfigInput } from './share-free';

/*
 * "설정 불러오기 / Load settings" of the free form (#348, audit F-23): pasted text is read the
 * way the classic panel reads it (src/ui/config-transfer.ts): a `TVT3-` code or v3 link is a free
 * config, a newer model's one is refused (ADR-0008 §6), anything else goes through the classic
 * parser (`TVT2-` codes, v1/v2 links). Pure; tests/config-import.test.ts.
 */

export type ImportError = ParseError | 'newerModel';

export type ImportOutcome =
  | { kind: 'free'; config: FreeConfig }
  | { kind: 'classic'; config: ScenarioConfig }
  | { kind: 'error'; error: ImportError };

/** What pasted text loads: a free config, a classic config, or why it loads nothing. */
export function readImport(text: string): ImportOutcome {
  if (freeInputModelNewer(text)) return { kind: 'error', error: 'newerModel' };
  const free = parseFreeConfigInput(text);
  if (free) return { kind: 'free', config: free };
  const res = parseConfigInput(text);
  return res.ok ? { kind: 'classic', config: res.config } : { kind: 'error', error: res.error };
}

/** Errors about the text's shape: their message ends with the format to paste (`xfer.err.format`). */
const FORMAT_ERRORS: ReadonlySet<ImportError> = new Set(['alphabet', 'json', 'shape', 'noPayload']);

/** The message of an import error, with the expected format where the text had the wrong shape. */
export function importErrorText(error: ImportError, lang: Lang): string {
  const text = sm(lang, `xfer.err.${error}`);
  return FORMAT_ERRORS.has(error) ? `${text} ${sm(lang, 'xfer.err.format')}` : text;
}
