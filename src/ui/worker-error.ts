import { t } from './i18n';

/**
 * The error of a worker's `error` event. A worker that never started (its script blocked or
 * missing) fires one with an empty message; that case gets the page's words instead of an
 * internal English string (#350, audit F-28). A message from inside a running worker is kept.
 */
export function workerError(e: Pick<ErrorEvent, 'message'>): Error {
  return new Error(e.message || t('run.workerFailed'));
}
