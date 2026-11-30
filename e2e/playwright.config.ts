import { defineConfig, devices } from '@playwright/test';
/**
 * End-to-end tests against the whole app running in Docker (docker compose up -d --build):
 * frontend + backend on BASE_URL and Mailpit (the test mail inbox) on MAILPIT_URL.
 */
export default defineConfig({
    testDir: './tests',
    // One worker: the tests share the user created in auth.setup.ts and the backend limits registrations per IP
    workers: 1,
    fullyParallel: false,
    retries: process.env.CI ? 1 : 0,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: process.env.BASE_URL ?? 'http://localhost:8080',
        locale: 'es-ES',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
    },
    // Google Chrome instead of Playwright's Chromium
    projects: [
        // Registers, verifies and logs in a new user; the other projects reuse its session
        { name: 'setup', testMatch: /auth\.setup\.ts/, use: { channel: 'chrome' } },
        {
            name: 'guest',
            testMatch: /guest\.spec\.ts/,
            use: { ...devices['Desktop Chrome'], channel: 'chrome' },
        },
        {
            name: 'logged-in',
            testMatch: /(comments|studio|search)\.spec\.ts/,
            dependencies: ['setup'],
            use: { ...devices['Desktop Chrome'], channel: 'chrome', storageState: '.auth/user.json' },
        },
    ],
});