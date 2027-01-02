import { expect, test, type Page } from "@playwright/test";

// 뉴스 목록에서 같은 이야기 기사를 하루 안에서 카드 하나로 묶기(이슈 #698). 기사와 이야기 이름은 e2e/api-recording.json에 있다

const day = (page: Page, name: string) => page.getByRole("region", { name });

async function load(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test("같은 이야기 기사는 그날 건수와 가장 최근 기사 한 건만 카드에 보이고, 나머지 기사는 '그 밖의 소식'에 모인다", async ({ page }) => {
  await load(page, "/news");
  const sunday = day(page, "12월 13일(일)");

  await expect(sunday.getByRole("heading", { level: 3 })).toHaveText([/^김하성 계약 혹평\s*기사 3건$/, "그 밖의 소식"]);
  // 주제 카드의 가장 최근 기사 한 건 + 안 묶인 세 건. 묶인 나머지 두 건은 휴대폰에서 보이지 않는다
  const links = sunday.locator("a[href^='/news/']").filter({ visible: true });
  await expect(links).toHaveCount(4);
  await expect(links.first()).toHaveAttribute("href", "/news/1117");
  await expect(links.nth(1)).toHaveAttribute("href", "/news/1104");
});

test("묶을 이야기가 없는 날은 제목 없이 기사만 둔다", async ({ page }) => {
  await load(page, "/news");
  const friday = day(page, "12월 11일(금)");

  await expect(friday.locator("a[href^='/news/']")).toHaveCount(3);
  await expect(friday.getByRole("heading", { level: 3 })).toHaveCount(0);
});

test("자정 직후에 나온 대표 기사도 서버가 준 날짜에 놓는다", async ({ page }) => {
  await load(page, "/news");

  // 1088번은 13일 0시 10분 기사지만, 같은 글을 먼저 낸 언론사가 있어 서버가 12일에 놓았다
  await expect(day(page, "12월 12일(토)").locator("a[href='/news/1088']")).toBeVisible();
  await expect(day(page, "12월 13일(일)").locator("a[href='/news/1088']")).toHaveCount(0);
});

test("'기사 2건'을 누르면 고른 선수를 지킨 채 그 이야기 기사 목록이 맨 위부터 열리고, 뒤로 가면 돌아온다", async ({ page }) => {
  await load(page, "/news?player=이정후");
  await day(page, "12월 8일(화)").getByRole("link", { name: "이정후 트레이드설 기사 2건" }).click();

  await expect.poll(() => new URL(page.url()).searchParams.get("story")).toBe("이정후 트레이드설");
  expect(new URL(page.url()).searchParams.get("player")).toBe("이정후");
  // 거른 목록은 묶지 않는다
  await expect(page.getByRole("heading", { name: "그 밖의 소식" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "이정후 트레이드설, 이야기 끄기" })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.goBack();

  await expect(page.getByRole("heading", { name: "그 밖의 소식" }).first()).toBeVisible();
});

test("PC는 주제 카드 오른쪽에 그다음 제목을 두 개까지 더 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await load(page, "/news");

  const links = day(page, "12월 13일(일)").locator("a[href^='/news/']").filter({ visible: true });
  await expect(links).toHaveCount(6);
  await expect(links.nth(1)).toHaveAttribute("href", "/news/1093");
  await expect(links.nth(2)).toHaveAttribute("href", "/news/1091");
});

test("키보드로 더 보면 새로 붙은 날짜의 맨 위 링크로 포커스가 간다", async ({ page }) => {
  await load(page, "/news");
  const more = page.getByRole("button", { name: /더 보기/ });
  await more.focus();
  await page.keyboard.press("Enter");

  await expect(day(page, "12월 7일(월)").getByRole("link", { name: "이정후 최악 계약 기사 7건" })).toBeFocused();
});
