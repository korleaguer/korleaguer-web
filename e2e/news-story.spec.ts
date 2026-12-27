import { expect, test, type Page } from "@playwright/test";

// 뉴스 탭 맨 위 이번 주 이야기 알약과 검색(이슈 #678). 이야기(?story=)와 검색어(?q=)는 한 번에 하나만 쓴다.
// 가짜 api는 거르지 않고 늘 같은 목록을 주므로 주소와 켜진 알약만 본다

const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name);

async function load(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test("이야기 알약을 누르면 고른 선수 안에서 그 이야기로 거르고, 다시 누르면 풀린다", async ({ page }) => {
  await load(page, "/news?player=김혜성");
  await page.getByRole("link", { name: "키움 복귀설, 이 이야기 기사만 보기" }).click();

  await expect.poll(() => param(page, "story")).toBe("키움 복귀설");
  expect(param(page, "player")).toBe("김혜성");
  const on = page.getByRole("link", { name: "키움 복귀설, 이야기 끄기" });
  await expect(on).toHaveAttribute("aria-current", "true");

  await on.click();

  await expect.poll(() => param(page, "story")).toBeNull();
  expect(param(page, "player")).toBe("김혜성");
});

test("이야기를 고른 채 검색하면 이야기가 풀리고, 취소하면 고른 이야기로 돌아온다", async ({ page }) => {
  await load(page, "/news?story=키움 복귀설");
  await page.getByRole("button", { name: /^검색/ }).click();
  await page.getByRole("searchbox").fill("홈런");

  await expect.poll(() => param(page, "q")).toBe("홈런");
  expect(param(page, "story")).toBeNull();

  await page.getByRole("button", { name: "취소" }).click();

  await expect.poll(() => param(page, "story")).toBe("키움 복귀설");
  expect(param(page, "q")).toBeNull();
});

test("지금 목록에 없는 지난 이야기 주소로 들어와도 켜진 알약이 보인다", async ({ page }) => {
  await load(page, "/news?story=지난달 이야기");
  await expect(page.getByRole("link", { name: "지난달 이야기, 이야기 끄기" })).toBeVisible();
});

test("선수를 바꾸면 고른 이야기는 이어 가지 않는다", async ({ page }) => {
  await load(page, "/news?story=키움 복귀설");
  await page.getByRole("navigation", { name: "선수 고르기" }).getByRole("link", { name: /이정후/ }).click();

  await expect.poll(() => param(page, "player")).toBe("이정후");
  expect(param(page, "story")).toBeNull();
});

test("PC에서 말을 친 직후 이야기를 누르면 이야기가 남고, 기다리던 검색은 버린다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await load(page, "/news");
  await page.getByRole("searchbox").fill("홈런");
  await page.getByRole("link", { name: "키움 복귀설, 이 이야기 기사만 보기" }).click();

  await expect.poll(() => param(page, "story")).toBe("키움 복귀설");
  await expect(page.getByRole("searchbox")).toHaveValue("");
  // 치다 멈춘 뒤 찾기까지 가장 긴 기다림(1.5초, typingPause)이 지나도 그대로인지 본다
  await page.waitForTimeout(1700);
  expect(param(page, "story")).toBe("키움 복귀설");
  expect(param(page, "q")).toBeNull();
});
