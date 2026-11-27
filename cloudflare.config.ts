import { bindings, defineConfig, triggers } from 'cf/config';

export default defineConfig({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
  worker: {
    name: 'chickmart-marketplace',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-07-30',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true,
    previewUrls: false,
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api', '/api/*'] },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        id: process.env.CHICKMART_D1_DATABASE_ID || '8cfab235-0016-49cc-b220-61323076b523',
      }),
      BETTER_AUTH_SECRET: bindings.secret(),
      ...(process.env.CHICKMART_APP_ORIGIN
        ? { APP_ORIGIN: bindings.text(process.env.CHICKMART_APP_ORIGIN) }
        : {}),
      ...(process.env.CHICKMART_TURNSTILE_SITE_KEY
        ? {
            TURNSTILE_SITE_KEY: bindings.text(process.env.CHICKMART_TURNSTILE_SITE_KEY),
            TURNSTILE_SECRET: bindings.secret(),
          }
        : {}),
    },
    triggers: [triggers.scheduled({ schedule: '17 * * * *' })],
    observability: {
      enabled: true,
      headSamplingRate: 0.1,
      traces: { enabled: true, headSamplingRate: 0.01 },
    },
  },
});
