import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPECIES_GUIDE } from '../src/content/species-guide';
import { ko } from '../src/i18n/ko';
import { shareKo } from '../src/share/messages-ko';
import { FREE_PRESETS } from '../src/sim/free/presets';
import { CUP_WORDS } from '../src/ui/cup/cup-words';

/*
 * The Korean glossary (docs/GLOSSARY.md, #339): one full and one short name per species, and
 * one label per action. Patch notes are a record of their time and are not checked.
 */

/** Species names the Korean UI does not use, with why. */
const BANNED: readonly [RegExp, string][] = [
  [/T-Rex/, 'English short name; Korean short name is 티렉스'],
  [/티라노(?!사우루스)/, 'use 티라노사우루스 (full) or 티렉스 (short)'],
  [/스피노(?!사우루스)/, 'use 스피노사우루스'],
  [/다시 \(새 판\)/, 'the re-run button is 다시 실행'],
];

function korean(): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(ko)) out.push([`ko.ts ${k}`, v]);
  for (const [k, v] of Object.entries(shareKo)) out.push([`messages-ko.ts ${k}`, v]);
  for (const [k, v] of Object.entries(CUP_WORDS.ko)) out.push([`cup-words ${k}`, v]);
  for (const p of FREE_PRESETS) {
    out.push([`preset ${p.id} name`, p.name.ko]);
    out.push([`preset ${p.id} why`, p.why.ko]);
  }
  for (const [id, g] of Object.entries(SPECIES_GUIDE)) out.push([`species guide ${id}`, g.note.ko]);
  for (const page of ['guide', 'model', 'parameters']) {
    out.push([`/${page}/`, readFileSync(`${page}/index.html`, 'utf8')]);
  }
  return out;
}

describe('Korean glossary', () => {
  it('uses one full and one short name per species', () => {
    for (const [where, text] of korean()) {
      for (const [re, why] of BANNED) expect(re.test(text), `${where}: ${why}`).toBe(false);
    }
  });

  it('names T. rex 티라노사우루스 in full and 티렉스 with a count', () => {
    expect(ko['species.trex']).toBe('티라노사우루스');
    expect(ko['species.trex.one']).toBe('티렉스');
    expect(ko['species.trex.other']).toBe('티렉스');
  });

  it('labels the actions as the glossary does', () => {
    expect(ko['run.start']).toBe('시뮬레이션 실행');
    expect(ko['simple.again']).toBe('다시 실행');
    expect(ko['live.newRun']).toBe('새 판');
    expect(shareKo['rs.share']).toBe('결과 공유');
    expect(ko['share.copy']).toBe('설정 링크 복사');
    expect(ko['free.copyCode']).toBe('설정 코드 복사');
  });
});
