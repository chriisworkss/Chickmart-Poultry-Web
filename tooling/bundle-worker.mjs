import { build } from 'esbuild';

export function bundleWorker(outfile, minify = false) {
  return build({
    entryPoints: ['worker/index.ts'],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    conditions: ['workerd', 'worker', 'browser'],
    external: ['node:*', 'cloudflare:*'],
    minify,
    logLevel: 'warning',
  });
}
