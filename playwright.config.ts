import { defineConfig, devices } from '@playwright/test';

// Uses the locally installed Google Chrome, so no browser download is needed.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4174',
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: {
    command: 'npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174',
    // vite preview serves dist/ from disk, so a running server always reflects the latest build.
    reuseExistingServer: true,
  },
});
