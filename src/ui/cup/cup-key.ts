/*
 * The localStorage keys of a saved cup (listed on the privacy pages, tests/pages.test.ts). Kept
 * apart from the stores so the reset pages can look for a saved cup (#333) without bundling the
 * cup model.
 */
/** The cup checkpoint of /play/ (#279). */
export const CUP_STORE_KEY = 'trexsim.cup';

/** The streamer session of /studio/ (#314): its cup and session log. */
export const STREAM_STORE_KEY = 'trexsim.stream';
