/*
 * Lobby prefetch (#332, docs/PERFORMANCE.md#lobby-prefetch-332). The build writes the simulator
 * page of the lobby's language and the files it loads into `<meta name="play-prefetch">`
 * (vite.prefetch.ts). Once the lobby has finished loading, they are requested with
 * `rel="prefetch"`, so the simulator opens from the cache. Prefetching earlier competed with the
 * lobby's own files and moved its LCP from about 1.1 s to 1.8 s.
 */

/** Root-absolute same-origin paths from the meta content; anything else is dropped. */
export function prefetchPaths(content: string): string[] {
  return content.split(' ').filter((p) => /^\/[\w./-]*$/.test(p) && !p.startsWith('//'));
}

/** Append a prefetch link per path in `doc`'s play-prefetch meta, unless the user saves data. */
export function prefetchPlay(doc: Document, saveData: boolean): number {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="play-prefetch"]');
  const paths = meta && !saveData ? prefetchPaths(meta.content) : [];
  for (const href of paths) {
    doc.head.append(Object.assign(doc.createElement('link'), { rel: 'prefetch', href }));
  }
  return paths.length;
}

/** Run {@link prefetchPlay} once the page has loaded. */
export function prefetchPlayAfterLoad(): void {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const run = (): number => prefetchPlay(document, saveData === true);
  if (document.readyState === 'complete') run();
  else addEventListener('load', run, { once: true });
}
