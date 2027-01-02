import { expect, test, type Page } from "@playwright/test";

// 머리글의 밝은·어두운 화면 바꾸기(이슈 #682)

const LIGHT = "rgb(238, 240, 243)";
const DARK = "rgb(14, 17, 22)";

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const toDark = (page: Page) => page.getByRole("button", { name: "어두운 화면으로 바꾸기" });
const toLight = (page: Page) => page.getByRole("button", { name: "밝은 화면으로 바꾸기" });

for (const system of ["light", "dark"] as const) {
  test(`기기 설정이 ${system}일 때 반대로 바꾸면 새로고침해도 남고, 되돌리면 다시 기기 설정을 따른다`, async ({ page }) => {
    const [own, other] = system === "light" ? [LIGHT, DARK] : [DARK, LIGHT];
    const [change, back] = system === "light" ? [toDark(page), toLight(page)] : [toLight(page), toDark(page)];
    await page.emulateMedia({ colorScheme: system });
    await page.goto("/");
    expect(await background(page)).toBe(own);

    await change.click();
    await expect.poll(() => background(page)).toBe(other);
    await page.reload();
    expect(await background(page)).toBe(other);

    await back.click();
    await expect.poll(() => background(page)).toBe(own);
    await page.emulateMedia({ colorScheme: system === "light" ? "dark" : "light" });
    await expect.poll(() => background(page)).toBe(other);
  });
}

test("바꿀 때 화면을 겹쳐 넘기고, 동작 줄이기면 바로 바꾼다", async ({ page }) => {
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document);
    Object.assign(window, { fades: 0 });
    document.startViewTransition = (callback) => {
      (window as unknown as { fades: number }).fades += 1;
      return start(callback);
    };
  });
  const fades = () => page.evaluate(() => (window as unknown as { fades: number }).fades);
  await page.goto("/");
  await toDark(page).click();
  await expect.poll(() => background(page)).toBe(DARK);
  expect(await fades()).toBe(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await toLight(page).click();
  await expect.poll(() => background(page)).toBe(LIGHT);
  expect(await fades()).toBe(1);
});

/** 앱이 문서를 그리기 전에 넣는 값(korleaguer-app src/lib/site.ts appBootScript). 앱으로 보낸 메시지는 window.sent에 모은다 */
const openInApp = async (page: Page, features: string[]) => {
  await page.addInitScript((list) => {
    const sent: string[] = [];
    Object.assign(window, {
      sent,
      KORLeaguerApp: { platform: "ios", version: "0.2.0", features: list },
      ReactNativeWebView: { postMessage: (message: string) => sent.push(message) },
    });
    new MutationObserver((_, observer) => {
      if (!document.documentElement) return;
      document.documentElement.setAttribute("data-app", "ios");
      observer.disconnect();
    }).observe(document, { childList: true });
  }, features);
  await page.goto("/");
};

test("바꾸기를 지원하는 앱에서는 앱에 맡기고 웹은 기기 저장소를 쓰지 않는다", async ({ page }) => {
  await openInApp(page, ["login", "theme"]);
  await toDark(page).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent: string[] }).sent)).toContain('{"type":"toggle-theme"}');
  expect(await page.evaluate(() => [document.documentElement.dataset.theme ?? null, localStorage.getItem("kl_theme")])).toEqual([null, null]);
});

test("바꾸기를 모르는 옛 앱에서는 버튼을 숨긴다", async ({ page }) => {
  await openInApp(page, ["login"]);
  await expect(toDark(page)).toBeHidden();
});

for (const width of [360, 390, 430, 481]) {
  test(`${width}px 폭에서 메뉴 네 칸이 가려지지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(toDark(page)).toBeVisible();
    const hidden = await page.getByRole("navigation", { name: "주요 메뉴" }).evaluate((nav) => nav.scrollWidth - nav.clientWidth);
    expect(hidden).toBeLessThanOrEqual(1);
  });
}
