# ADR-0009: Stateless Pages Functions for streamer chat

- Status: Accepted. The owner chose this option on 2026-12-16 ("세 플랫폼 함께 (함수 사용)": Functions for Chzzk and SOOP, YouTube straight from the browser, streamer mode kept ad-free).
- Date: 2026-12-16
- Issue: #398 (epic #397; research history #118)
- Amends: [ADR-0003](0003-no-backend-url-sharing.md), [ADR-0006](0006-pages-function-share-previews.md)

## Context

Streamer mode (`/studio/` controls, `/overlay/` computes) takes viewer predictions on the honor system only ([RENEWAL-1.0.md §4.5](../design/RENEWAL-1.0.md#45-predictions-and-votes-without-a-backend)). The owner wants chat from Chzzk, YouTube Live and SOOP, also during a multistream session where one broadcast goes to all three platforms and every chat counts towards one result.

What each platform needs (official developer documentation, re-read 2026-12-16):

| Platform | Read chat from                                                | Needs a secret       | Browser can call it directly                                       |
| -------- | ------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------ |
| YouTube  | `liveChatMessages.list` with an API key (public live chats)   | no                   | yes                                                                |
| Chzzk    | Socket.IO 2.x session from the Open API, streamer OAuth       | yes (token exchange) | no: the session API answered our origin with CORS 403 (2026-10-26) |
| SOOP     | Chat SDK (browser script), streamer OAuth, own broadcast only | yes (token exchange) | the SDK yes; the token exchange needs the secret                   |

ADR-0003 rules out a backend and ADR-0006 allows one Function for result-link previews and nothing else. A client secret cannot ship to the browser, so Chzzk and SOOP cannot work without some server code.

An always-on server (a VPS or a Worker holding sockets) was considered and declined: it costs money, holds viewer data and needs uptime. A Durable Objects relay stays the fallback if the Chzzk chat socket refuses a browser origin (not yet verifiable without a registered app).

## Decision

1. **Chat runs in the streamer's browser.** `/studio/` opens the platform connections, reads chat, and keeps the tally (#399). Messages never pass through our Functions. `/overlay/` receives counts only, never names or message text.
2. **Stateless Functions under `/api/chat/`** for exactly these steps:
   - Chzzk: OAuth callback (authorization code → tokens), token refresh, session URL and chat subscription (CORS) (#401).
   - SOOP: authorization code → tokens, refresh, and handing the access token to the studio's Chat SDK (#402).
   - Nothing else. YouTube uses no Function (#400).
3. **Secrets live in Cloudflare environment variables** (`CHZZK_CLIENT_ID`, `CHZZK_CLIENT_SECRET`, `SOOP_CLIENT_ID`, `SOOP_CLIENT_SECRET`, `CHAT_COOKIE_KEY`), set for preview deployments only until streamer mode reaches production. A Function without its variables answers 503 and does nothing else.
4. **No storage.** No KV, D1, R2, cache API or logging of chat, tokens or user ids. The platform tokens (access and refresh) are kept only in the streamer's own HttpOnly, Secure, SameSite=Strict cookie scoped to the platform's `/api/chat/<platform>` path, encrypted with AES-256-GCM under `CHAT_COOKIE_KEY`; the Function makes the token-bearing calls itself, so no Chzzk token ever reaches the page. (Corrected in #401: the first text let the access token reach the page.) SOOP is the exception: its Chat SDK sends the access token from the browser, so `POST /api/chat/soop/token` returns the access token (8 h) to `/studio/`; the refresh token stays in the cookie (#402).
5. **OAuth state** is a random value the login Function sets in a 10-minute HttpOnly, SameSite=Lax cookie and the callback compares; redirect URIs are fixed per deployment host (`<origin>/api/chat/<platform>/callback`). (Corrected in #401: the first text kept the state in `sessionStorage`, which the callback, running on the server, cannot read.) SOOP's `auth/code` documents no `state` parameter; the login still sends one and sets the cookie, and the callback accepts a code only while that cookie is present and, when SOOP passes `state` back, only if it matches. Without an echoed state this is weaker than OAuth state: a forged callback within the 10 minutes after the streamer started a sign-in could connect them to another account's chat (#402).
6. **Routes.** `public/_routes.json` adds `/api/chat/*`. Every other static path still never invokes a Function.
7. **No runtime dependency** (ADR-0004 stands): the Chzzk socket uses a small in-repo Socket.IO v2 / Engine.IO v3 client over `WebSocket`. The SOOP Chat SDK is the platform's own script; `/studio/` loads it only after the streamer chooses SOOP, pinned by Subresource Integrity, through its own Trusted Types policy (`soop-sdk`), and only `/studio/` widens its CSP for SOOP's hosts (#402).
8. **Ads.** `/studio/` and `/overlay/` already never carry ads ([RENEWAL-1.0.md §7.3](../design/RENEWAL-1.0.md#73-placement-by-page-type)). Chzzk developer terms (item 13, read 2026-10-26) and SOOP developer terms (article 11-2) forbid ads or monetization in an app using their API without consent. The registered app and its redirect URIs point at the streamer pages only. Whether the platforms judge the whole site or only those pages is asked in writing before release; if the answer is the whole host, streamer mode moves to a separate ad-free host.

## Limits and fallback

- Requests: a session costs a handful of Function calls (callback, a refresh about once a day, a session URL per connect). Far under the 100,000/day Workers Free quota shared with ADR-0006; Fail open stays as set in ADR-0006 (chat then fails to connect; the honor-system prompt still works).
- YouTube quota: 10,000 units/day per Google project; one `liveChatMessages.list` call costs 5 units, so polling every 5 s lasts about 2.7 h a day. The adapter polls only while a vote window is open and never faster than the API's `pollingIntervalMillis`. Each streamer uses their own key.
- If the Chzzk chat socket rejects a browser origin, a relay is needed; that change, with a cost estimate, goes back to the owner before any work.

## Consequences

- ADR-0003 is amended: the site has server code beyond link previews, but still stores nothing and runs no simulation on the server (ADR-0001 stands).
- ADR-0006's "no outgoing requests, no cookies" applies to the `/r/` Function only; the chat Functions follow the rules above.
- Owner actions: register the developer apps (Chzzk developer center, SOOP Developers, a Google Cloud project for the YouTube key), set the environment variables, and send the written ads question (#404).
