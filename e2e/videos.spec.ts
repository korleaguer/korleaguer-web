import { expect, test, type Page } from "@playwright/test";

// 영상 메뉴 순서: 이 기기에서 안 본 영상이 먼저다(이슈 #642). 3초 본 영상만 뒤로 가고, 공유 주소로 연 영상은 이미 봤어도 맨 앞이다

/** 지금 목록의 제목(위에서부터) */
async function titles(page: Page) {
  await page.waitForSelector("[data-index]");
  return page.locator("[data-index] h2").allInnerTexts();
}

const seenCookie = async (page: Page) =>
  (await page.context().cookies(new URL("/videos", page.url()).href)).find((c) => c.name === "kl_videos_seen")?.value ?? "";

test("3초 본 영상은 다음에 열면 맨 뒤로 간다", async ({ page }) => {
  await page.goto("/videos");
  const before = await titles(page);
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  // 보는 동안에는 순서가 그대로다
  expect(await titles(page)).toEqual(before);

  await page.reload();
  const after = await titles(page);
  // 화면 가까이 있는 장은 제목만, 먼 장은 '선수 제목'이라 끝부분으로 견준다
  expect(after.at(-1)).toContain(before[0]);
  expect(before[1]).toContain(after[0]);
});

test("휙 넘긴 영상은 본 것으로 남기지 않는다", async ({ page }) => {
  await page.goto("/videos");
  await titles(page);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const list = document.querySelector("[data-index]")?.parentElement;
    if (list) list.scrollTop = list.clientHeight;
  });
  await page.waitForTimeout(2500);
  expect(await seenCookie(page)).toBe("");
});

test("이미 본 영상도 경기 주소로 열면 맨 앞에 나온다", async ({ page }) => {
  await page.goto("/videos");
  const first = (await titles(page))[0];
  const link = await page.locator('[data-index="0"] a[href^="/players/"]').getAttribute("href");
  const [, player, game] = link?.match(/\/players\/(\d+)\?game=(\d+)/) ?? [];
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  await page.goto(`/videos?player=${player}&game=${game}`);
  expect((await titles(page))[0]).toBe(first);
});

test("앱을 내렸다가 돌아와 3초 보면 본 것으로 남는다", async ({ page }) => {
  await page.goto("/videos");
  await titles(page);
  const setVisible = (state: "hidden" | "visible") =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await setVisible("hidden");
  await page.waitForTimeout(3500);
  expect(await seenCookie(page)).toBe("");
  await setVisible("visible");
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
});

test("다른 화면에 갔다가 메뉴로 다시 열면 안 본 영상부터, 뒤로 가기로 돌아오면 보던 영상 그대로다", async ({ page }) => {
  await page.goto("/videos");
  const before = await titles(page);
  await expect.poll(() => seenCookie(page), { timeout: 8000 }).toHaveLength(3);
  const shownFirst = page.locator('[data-index="0"] h2').filter({ visible: true });

  await page.locator('[data-index="0"] a[href^="/players/"]').click();
  await page.waitForURL(/\/players\//);
  await page.goBack();
  await expect(shownFirst).toHaveText(before[0]);

  await page.locator('[data-index="0"] a[href^="/players/"]').filter({ visible: true }).click();
  await page.waitForURL(/\/players\//);
  await page.locator('[data-site-header] a[href="/videos"]').click();
  await page.waitForURL(/\/videos$/);
  await expect(shownFirst).toHaveText(before[1]);
});
