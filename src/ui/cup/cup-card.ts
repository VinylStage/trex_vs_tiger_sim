import { bracketMatches, BRACKETS } from '../../sim/cup/bracket';
import type { CupSpec } from '../../sim/cup/cup';
import { curatedBracket } from '../../sim/cup/curated';
import type { Lang } from '../../i18n/lang';
import { interpolate, type Vars } from '../../i18n/lang';
import { sm } from '../../share/messages';
import { cupTeamName } from '../../share/result-text';
import {
  CARD_FONT,
  CARD_PALETTE,
  CARD_SIZE,
  STORY_SAFE,
  loadCardFonts,
  type CardFormat,
  type RenderedCard,
} from '../result-card';
import { roundName, type RoundName } from './cup-model';
import { CUP_WORDS, type CupKey } from './cup-words';

/*
 * The bracket result card of a cup link (#277): a PNG like the result card (src/ui/result-card.ts,
 * the same sizes, palette, fonts and watermark), drawn from the link's winners alone, so the
 * result page never simulates. It stays abstract like every share card (docs/ICONS.md): team
 * names and plain marks, no species icons. `cupCardModel` is pure and tested; `drawCupCard` only
 * paints it.
 */

const cw = (lang: Lang, key: CupKey, vars?: Vars): string =>
  interpolate(CUP_WORDS[lang][key], vars);

export interface CupCardMatch {
  readonly a: string;
  readonly b: string;
  /** Winning side, or null while undecided. */
  readonly winner: 0 | 1 | null;
}

export interface CupCardRound {
  readonly name: string;
  readonly round: RoundName;
  readonly matches: readonly CupCardMatch[];
}

export interface CupCardModel {
  readonly brand: string;
  readonly title: string;
  readonly subtitle: string;
  readonly championLabel: string;
  /** The champion's team, or the progress line of a cup still running. */
  readonly champion: string;
  /** Every round from the first; the drawing picks the last ones that fit. */
  readonly rounds: readonly CupCardRound[];
  readonly disclaimer: string;
  readonly domain: string;
}

/** What the card says about a cup, from its spec, its winner checksum and its battle count. */
export function cupCardModel(
  spec: CupSpec,
  w: readonly (number | null)[],
  battles: number,
  lang: Lang,
  domain: string,
): CupCardModel {
  const team = (i: number | null): string => {
    const e = i === null ? undefined : spec.entries[i];
    return e ? cupTeamName(e.sp, e.n, lang) : cw(lang, 'cup.tbd');
  };
  const won: (number | null)[] = [];
  const rounds: CupCardRound[] = [];
  for (const m of bracketMatches(spec.format)) {
    const entrant = (k: 0 | 1): number | null => {
      const f = m.feeds[k];
      return f.kind === 'entry' ? f.entry : (won[f.match] ?? null);
    };
    const a = entrant(0);
    const b = entrant(1);
    const x = w[m.matchIndex] ?? null;
    won.push(x);
    const name = roundName(spec, m.round);
    let r = rounds[m.round];
    if (!r) {
      r = { name: cw(lang, `cup.round.${name}`), round: name, matches: [] };
      rounds[m.round] = r;
    }
    (r.matches as CupCardMatch[]).push({
      a: team(a),
      b: team(b),
      winner: x === null ? null : x === a ? 0 : 1,
    });
  }
  const champ = w[w.length - 1] ?? null;
  const bracket = curatedBracket(spec.format).name[lang];
  return {
    brand: sm(lang, 'card.brand'),
    title: cw(lang, 'cup.title'),
    subtitle: `${bracket} · ${cw(lang, `cup.format.${spec.format}`)} · ${cw(lang, 'cup.card.battles', { n: battles })}`,
    championLabel: cw(lang, champ === null ? 'cup.card.running' : 'cup.card.champion'),
    champion:
      champ === null
        ? cw(lang, 'cup.card.progress', {
            done: battles,
            total: BRACKETS[spec.format].entrants - 1,
          })
        : team(champ),
    rounds,
    disclaimer: CUP_WORDS[lang]['cup.disclaimer'],
    domain,
  };
}

/** Every text the card draws, for font loading. */
export const cupCardTexts = (m: CupCardModel): string[] => [
  m.brand,
  m.title,
  m.subtitle,
  m.championLabel,
  m.champion,
  m.disclaimer,
  m.domain,
  ...m.rounds.flatMap((r) => [r.name, ...r.matches.flatMap((x) => [x.a, x.b])]),
];

const font = (weight: number, size: number): string => `${weight} ${size}px ${CARD_FONT}`;

function fit(
  ctx: CanvasRenderingContext2D,
  value: string,
  weight: number,
  size: number,
  maxWidth: number,
): void {
  let s = size;
  ctx.font = font(weight, s);
  while (s > 16 && ctx.measureText(value).width > maxWidth) {
    s -= 2;
    ctx.font = font(weight, s);
  }
}

function line(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  o: { weight: number; size: number; color: string; maxWidth: number; align?: CanvasTextAlign },
): void {
  fit(ctx, value, o.weight, o.size, o.maxWidth);
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

/** Rounds the card has room for: the last 3 in a story, the last 2 in a square. */
export const cardRounds = (m: CupCardModel, format: CardFormat): readonly CupCardRound[] =>
  m.rounds.slice(-(format === 'story' ? 3 : 2));

/** Paints the card on `canvas` at the format's size. */
export function drawCupCard(canvas: HTMLCanvasElement, m: CupCardModel, format: CardFormat): void {
  const { w, h } = CARD_SIZE[format];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  const P = CARD_PALETTE;
  const pad = 80;
  const inner = w - 2 * pad;
  const top = format === 'story' ? STORY_SAFE.top : 70;
  const bottom = h - (format === 'story' ? STORY_SAFE.bottom : 60);
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, w, h);
  let y = top;
  line(ctx, m.brand, pad, y, { weight: 700, size: 30, color: P.muted, maxWidth: inner });
  y += format === 'story' ? 96 : 78;
  line(ctx, m.title, pad, y, { weight: 900, size: 76, color: P.fg, maxWidth: inner });
  y += 54;
  line(ctx, m.subtitle, pad, y, { weight: 500, size: 30, color: P.muted, maxWidth: inner });
  y += format === 'story' ? 110 : 84;
  line(ctx, m.championLabel, pad, y, { weight: 700, size: 34, color: P.heavy, maxWidth: inner });
  y += format === 'story' ? 104 : 84;
  line(ctx, m.champion, pad, y, { weight: 900, size: 92, color: P.fg, maxWidth: inner });
  y += format === 'story' ? 90 : 64;
  // The last rounds, each a header and its matches; the winner in bold with a mark.
  const rounds = cardRounds(m, format);
  const rowH = format === 'story' ? 62 : 54;
  for (const r of rounds) {
    if (y + rowH > bottom - 90) break;
    line(ctx, r.name, pad, y, { weight: 800, size: 32, color: P.muted, maxWidth: inner });
    y += rowH;
    for (const x of r.matches) {
      if (y > bottom - 90) break;
      const half = (inner - 60) / 2;
      const side = (name: string, k: 0 | 1, x0: number): void => {
        const won = x.winner === k;
        if (won) {
          ctx.fillStyle = P.heavy;
          ctx.beginPath();
          ctx.arc(x0 + 10, y - 12, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        line(ctx, name, x0 + 30, y, {
          weight: won ? 800 : 500,
          size: 34,
          color: won ? P.fg : P.muted,
          maxWidth: half - 30,
        });
      };
      side(x.a, 0, pad);
      line(ctx, 'vs', pad + half + 30, y, {
        weight: 500,
        size: 26,
        color: P.muted,
        maxWidth: 60,
        align: 'center',
      });
      side(x.b, 1, pad + half + 60);
      y += rowH;
    }
    y += 18;
  }
  line(ctx, m.disclaimer, pad, bottom - 44, {
    weight: 500,
    size: 26,
    color: P.muted,
    maxWidth: inner,
  });
  line(ctx, m.domain, pad, bottom, { weight: 700, size: 28, color: P.muted, maxWidth: inner });
}

/** The card as a PNG, like `renderCard`. */
export async function renderCupCard(m: CupCardModel, format: CardFormat): Promise<RenderedCard> {
  await loadCardFonts(cupCardTexts(m));
  const canvas = document.createElement('canvas');
  drawCupCard(canvas, m, format);
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
  );
  return { blob, dataUrl, fileName: `animal-cup-${format}.png` };
}
