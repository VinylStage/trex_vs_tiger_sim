import { h } from '../dom';
import type { MsgKey } from '../i18n';

/**
 * Keyboard shortcuts of both replays (docs/REPLAY.md §8 and §14), as listed in the help and
 * announced through aria-keyshortcuts. The classic and the free replay share the same map.
 */
export const REPLAY_KEY_HELP: readonly { keys: readonly string[]; label: MsgKey }[] = [
  { keys: ['Space', 'K'], label: 'replay.keyPlay' },
  { keys: ['←', '→'], label: 'replay.keySeek' },
  { keys: ['Shift + ←', 'Shift + →', 'J', 'L'], label: 'replay.keySeekBig' },
  { keys: ['Page Up', 'Page Down'], label: 'replay.keyPage' },
  { keys: ['Home', 'End'], label: 'replay.keyEnds' },
  { keys: ['[', ']'], label: 'replay.keySpeed' },
  { keys: [',', '.'], label: 'replay.keyEvent' },
  { keys: ['C'], label: 'replay.keyContact' },
  { keys: ['F'], label: 'replay.keyView' },
];

/**
 * The shortcut help under a replay: the summary line names the main keys on screen, and opening
 * it lists them all (audit F-03, #330). Hidden on touch-only devices (styles.css).
 */
export function replayKeysHelp(): HTMLDetailsElement {
  const list = h('dl', { class: 'replay-keys-list' });
  for (const item of REPLAY_KEY_HELP) {
    const dt = h('dt', {});
    item.keys.forEach((k, i) => {
      if (i > 0) dt.append(' ');
      dt.append(h('kbd', { text: k }));
    });
    list.append(h('div', {}, dt, h('dd', { i18n: item.label })));
  }
  return h(
    'details',
    { class: 'replay-keys' },
    h(
      'summary',
      {},
      h('span', { i18n: 'replay.keysTitle' }),
      h('span', { class: 'replay-keys-hint', i18n: 'replay.keysHint' }),
    ),
    list,
  );
}
