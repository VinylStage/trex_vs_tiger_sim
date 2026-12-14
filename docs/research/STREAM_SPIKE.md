# Streamer mode spike: headless part (#311)

Date: 2026-12-14. Build: `main` at 0.2.33 plus test pages. Browser: Playwright Chromium 158.0.8127.88, headless, in the development container. Design: [RENEWAL-1.0.md §3.3, §10.7](../design/RENEWAL-1.0.md).

## Question

Route B (the default) needs four things to work inside one browser under the site's real headers (`public/_headers`: the strict CSP with `require-trusted-types-for 'script'; trusted-types sim-worker`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy: autoplay=()`):

1. The studio can open the overlay as a popup.
2. `BroadcastChannel('tvt-stream')` connects the studio, the popup and a worker inside the popup.
3. The popup can start module workers through the `sim-worker` Trusted Types policy.
4. Web Audio can start in the popup.

## Method

A small Node server served `dist/` and three test pages from the same origin, adding the `/*` headers from `public/_headers` to every response (`vite preview` does not apply `_headers`). The studio page opens the overlay with `window.open(url, 'tvt-overlay', 'popup,…')` on a button click. The overlay posts `hello`, answers a `ping`, starts a module worker through a `sim-worker` policy (the worker posts on the same channel), tries a worker from a plain string, and creates an `AudioContext`. The run was repeated with the launch flags `--autoplay-policy=no-user-gesture-required` (what OBS's embedded browser uses), `document-user-activation-required` (desktop Chrome's default) and `user-gesture-required`. The scripts stayed in the session's scratch folder and are not committed.

## Results

| Check                                         | Result                                                                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Popup from a click                            | Opens. `window.opener` stays set in the popup: COOP `same-origin` keeps same-origin openers.                                                               |
| BroadcastChannel studio ↔ popup               | Works both ways (`hello`, `ping` → `pong`).                                                                                                                |
| BroadcastChannel from a worker in the popup   | Works: the studio received the worker's message.                                                                                                           |
| Module worker through the `sim-worker` policy | Starts and answers.                                                                                                                                        |
| Module worker from a plain string             | Blocked with a `TypeError` and a Trusted Types console error, as intended. The overlay must create workers through the existing policy (`src/ui/pool.ts`). |
| Web Audio                                     | The context reported `running` under every flag, with and without a click. **Not conclusive**: headless Chromium did not apply the autoplay flags here.    |

## Conclusions

- Route B stays the default. Everything it needs inside one browser works under the production headers, so `/studio/` and `/overlay/` need no header changes for M4 core.
- The studio must open the overlay from a click (a popup opened without user activation is blocked by default in desktop browsers). The "방송 화면 열기" button already is one.
- Workers stay on the `sim-worker` policy; no new Trusted Types policy name is needed.
- Audio is open. Sound effects moved to 1.1, so 1.0 has no audio to start; the `autoplay=()` question goes to the 1.1 sound work and the owner's OBS check.

## Still open (owner part, OBS 30+ on Windows)

- Route B: Window Capture of the popup, desktop audio, the BitBlt / hardware-acceleration caveats.
- Route A: custom browser dock ↔ browser source over BroadcastChannel, module workers and Trusted Types inside OBS's embedded browser, `window.obsstudio` detection.

These are recorded for the owner test step of the 1.0 plan; the results go into `docs/STREAMING.md` (#317).
