import {
  CARD_IDS,
  cardDrawSeed,
  cardDef,
  drawCards,
  isCardEligible,
  type CardDraw,
  type CardId,
  type CardPacks,
} from '../free/cards.ts';
import { Rng, deriveSeed } from '../rng.ts';
import type { BatchCounts } from './decide.ts';

/**
 * Event matches of the Animal Cup (RENEWAL-1.0 §4.2: "every 4th match is an event match with a
 * guaranteed underdog-buff card"). Pure: whether a match is one derives from its index, and the
 * guaranteed card from the card draw's own seed, so a cup link reproduces the offer without a
 * field of its own (§10.3). The count doubling of §4.2 is not applied (docs/CUP.md §12.6).
 */

/** Every `EVENT_EVERY`-th match in play order is an event match: matches 3, 7, 11, … from 0. */
export const EVENT_EVERY = 4;

export const isEventMatch = (matchIndex: number): boolean =>
  matchIndex % EVENT_EVERY === EVENT_EVERY - 1;

/**
 * One-side cards that only help the side they are played on (Appendix B): the "underdog buff" an
 * event match guarantees. Agitation is a trade-off, Shaken a debuff and the what-if cards change
 * size, so none of them counts.
 */
export const EVENT_BUFF_CARDS: readonly CardId[] = [
  'second-wind',
  'rallying-cry',
  'focus',
  'power-surge',
  'adrenaline',
  'regroup',
];

/** Salt of the guaranteed card's draw, on top of the draw's own seed (`cardDrawSeed`). */
export const EVENT_SALT = 0x0e7e;

const BUFF_CODES: readonly number[] = EVENT_BUFF_CARDS.map((id) => CARD_IDS.indexOf(id));

export const isBuffCard = (code: number): boolean => BUFF_CODES.includes(code);

/**
 * The offer of an event match: the normal draw, and if it holds no buff card, its last card
 * replaced by an eligible buff card drawn from `Rng(deriveSeed(cardDrawSeed(d), 0, EVENT_SALT))`.
 * Same inputs, same cards; an unknown `mv` offers none, as `drawCards` does.
 */
export function eventCards(mv: number, packs: CardPacks, d: CardDraw): number[] {
  const cards = drawCards(mv, packs, d);
  if (cards.length === 0 || cards.some(isBuffCard)) return cards;
  const buffs = BUFF_CODES.filter((code) => {
    const def = cardDef(mv, code);
    return def !== undefined && isCardEligible(def, packs) && !cards.includes(code);
  });
  if (buffs.length === 0) return cards;
  const rng = new Rng(deriveSeed(cardDrawSeed(d), 0, EVENT_SALT));
  const out = [...cards];
  out[out.length - 1] = buffs[rng.int(buffs.length)] as number;
  return out;
}

/** The side with fewer wins in the pre-match batch (the underdog), or null on equal wins. */
export function underdogSide(batch: BatchCounts): 0 | 1 | null {
  if (batch.a === batch.b) return null;
  return batch.a < batch.b ? 0 : 1;
}
