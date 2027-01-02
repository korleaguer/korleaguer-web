import { test } from "@playwright/test";
test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 720 }, launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });
for (const scheme of ["light", "dark"] as const)
  test(`임시 사진 ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.route(/\.(m3u8|mp4)(\?|$)/, () => {});
    await page.goto("/videos");
    await page.waitForTimeout(3000);
    const shot = (await page.screenshot({ type: "jpeg", quality: 55 })).toString("base64");
    for (let i = 0; i * 3000 < shot.length; i++) console.log(`SHOT ${scheme} ${String(i).padStart(3, "0")} ${shot.slice(i * 3000, (i + 1) * 3000)}`);
  });
