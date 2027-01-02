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

test("앱 안에서는 바꾸기 버튼을 숨긴다", async ({ page }) => {
  await page.goto("/");
  await expect(toDark(page)).toBeVisible();
  await page.evaluate(() => document.documentElement.setAttribute("data-app", "ios"));
  await expect(toDark(page)).toBeHidden();
});

for (const width of [360, 390, 430, 449]) {
  test(`${width}px 폭에서 메뉴 네 칸이 가려지지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(toDark(page)).toBeVisible();
    const hidden = await page.getByRole("navigation", { name: "주요 메뉴" }).evaluate((nav) => nav.scrollWidth - nav.clientWidth);
    expect(hidden).toBeLessThanOrEqual(1);
  });
}
