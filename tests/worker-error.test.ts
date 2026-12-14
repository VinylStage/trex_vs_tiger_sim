import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ko } from '../src/i18n/ko';
import { setLang } from '../src/ui/i18n';
import { workerError } from '../src/ui/worker-error';

/* A worker that never started gets the page's words, not "worker failed to start" (#350, F-28). */

describe('workerError', () => {
  it('names a worker that never started in the page language', async () => {
    expect(workerError({ message: '' }).message).toBe(ko['run.workerFailed']);
    await setLang('en');
    expect(workerError({ message: '' }).message).toBe(en['run.workerFailed']);
    await setLang('ko');
  });

  it('keeps the message of an error from inside a running worker', () => {
    expect(workerError({ message: 'Uncaught RangeError: x' }).message).toBe(
      'Uncaught RangeError: x',
    );
  });

  it('says what to do next in both languages', () => {
    expect(ko['run.workerFailed']).toContain('새로 고치');
    expect(en['run.workerFailed']).toContain('Reload');
    expect(ko['load.chunkFailed']).toContain('새로 고치');
    expect(en['load.chunkFailed']).toContain('Reload');
  });
});
