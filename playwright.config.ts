import { defineConfig, devices } from "@playwright/test";

// iPhone checks: the WebKit engine (Safari's) at an iPhone's size, with touch.
// Chrome alone missed several iPhone-only bugs (focus in a dialog, viewport
// height, layout). Runs against the local dev server and local Supabase.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  // A dark phone: the look follows the phone (decision 4ב), and most checks
  // were written for the dark look. theme.spec.ts checks a light phone.
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", actionTimeout: 15_000, colorScheme: "dark" },
  projects: [{ name: "iphone", use: { ...devices["iPhone 13"] } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
