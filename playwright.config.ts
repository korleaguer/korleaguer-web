import { defineConfig, devices } from "@playwright/test";

// 화면 시험(이슈 #623). 녹화한 운영 api 응답(e2e/mock-api.mjs)으로 빌드한 웹을 띄워 휴대폰 폭에서 본다.
// 먼저 `npm run build`가 필요하다. 로컬에서 이미 띄운 서버가 있으면 그대로 쓴다.
const WEB_PORT = 3623;
const API_PORT = 18555;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    // 가장 좁은 휴대폰 폭으로 본다(UX-DIRECTION: 375px). 크로미움 하나로 시간을 아낀다
    { name: "휴대폰", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium", viewport: { width: 375, height: 812 } } },
  ],
  webServer: [
    {
      command: "node e2e/mock-api.mjs",
      url: `http://localhost:${API_PORT}/api/home`,
      env: { PORT: String(API_PORT) },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}/`,
      env: { API_BASE_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
