/**
 * The localStorage key of the cup checkpoint (listed on the privacy pages, tests/pages.test.ts).
 * Kept apart from cup-store.ts so the reset pages can look for a saved cup (#333) without
 * bundling the cup model.
 */
export const CUP_STORE_KEY = 'trexsim.cup';
