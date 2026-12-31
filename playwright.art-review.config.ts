import { defineConfig } from '@playwright/test';
import gameplay from './playwright.config';

export default defineConfig({
  ...gameplay,
  testMatch: '**/art-review.pw.ts',
  testIgnore: [],
  outputDir: 'test-results/art-review',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/art-review' }]],
  webServer: {
    command: 'bun run start:art-review',
    url: `${gameplay.use?.baseURL}/api/v1/catalog`,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
