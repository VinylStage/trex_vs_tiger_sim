/*
 * The worker URL under Trusted Types, in a module of its own so that the benchmark page (/bench/)
 * can use it without bundling the simulator's worker pool and, through it, the i18n runtime (#350).
 */

/** The subset of the Trusted Types API used here (not in TypeScript's DOM lib yet). */
export interface TrustedTypesLike {
  createPolicy(
    name: string,
    rules: { createScriptURL(input: string): string },
  ): { createScriptURL(input: string): unknown };
}

/**
 * The CSP's only Trusted Types policy (`trusted-types sim-worker`, docs/DEPLOYMENT.md). The Worker
 * constructor is a TrustedScriptURL sink, so under `require-trusted-types-for 'script'` it needs a
 * policy-made value. The policy accepts nothing but the bundled worker URL.
 */
export const WORKER_POLICY = 'sim-worker';

/** `url` as the Worker constructor accepts it under Trusted Types; the plain URL elsewhere. */
export function trustedWorkerUrl(url: string, tt: TrustedTypesLike | undefined): string {
  if (!tt) return url;
  const policy = tt.createPolicy(WORKER_POLICY, {
    createScriptURL(input) {
      if (input !== url) throw new TypeError(`${WORKER_POLICY}: unexpected URL`);
      return input;
    },
  });
  return policy.createScriptURL(url) as string;
}
