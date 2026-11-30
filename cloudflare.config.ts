import { defineConfig } from 'cf/config';

export default defineConfig({
  accountId: '0bf515403b6b64b126547a410a94478e',
  worker: {
    name: 'holidayhost',
    compatibilityDate: '2026-11-30',
    assets: {
      htmlHandling: 'none',
      notFoundHandling: '404-page',
    },
  },
});
