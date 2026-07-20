import { defineConfig } from '@playwright/test';

/**
 * E2E do playground (modelo do harness do SVGEngine): o webServer sobe o
 * ng serve e os testes exercitam o DnD REAL (mouse) — o que o unit test
 * não cobre. Viewport largo para as 5 colunas do demo ficarem visíveis.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4316',
    viewport: { width: 1700, height: 900 },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'npx ng serve playground --port 4316',
    url: 'http://localhost:4316',
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
