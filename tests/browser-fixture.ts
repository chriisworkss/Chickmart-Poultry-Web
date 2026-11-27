import { test as playwright, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
// @ts-expect-error Local tooling runs directly in Node.
import { createRuntime } from '../tooling/runtime.mjs';

export const test = playwright.extend<object, { runtimeURL: string }>({
  // Playwright requires an object pattern for fixture dependencies.
  runtimeURL: [
    async ({}, use) => {
      const directory = await mkdtemp(path.join(tmpdir(), 'chickmart-browser-'));
      const runtime = await createRuntime({ directory });
      try {
        await use((await runtime.ready).origin);
      } finally {
        await runtime.dispose();
        await rm(directory, { recursive: true, force: true });
      }
    },
    { scope: 'worker', timeout: 30_000 },
  ],
  baseURL: async ({ runtimeURL }, use) => {
    await use(runtimeURL);
  },
});
export { expect };
