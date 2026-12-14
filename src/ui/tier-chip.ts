import { sm } from '../share/messages';
import { outcomeTier, winnerOf, type Shares } from '../share/result-text';
import { h } from './dom';
import { getLang } from './i18n';

/**
 * The outcome chip ("접전", "압승", "이변"…) that the result page `/r/` and the result card show,
 * so the simulator's own result shows it too (#338, audit F-11, GX-06). `baseline` is the
 * matchup the "upset" tier compares with: the default matchup for classic results, the result
 * itself for free results, which have no baseline (as in `freeResultView`).
 */
export function tierChip(shares: Shares, baseline?: Shares): HTMLElement {
  const tier = outcomeTier(shares, baseline);
  return h('span', {
    class: `verdict-tier verdict-tier-${winnerOf(shares)}`,
    text: sm(getLang(), `tier.${tier}`),
  });
}
