import { expect, test } from "@playwright/test";

// 기사 페이지 '관련 기사'(사용자 2027-01-03): 읽는 기사와 같은 이야기는 카드 하나로 묶되 가장 최근 기사 한 건은 바로 열 수 있다.
// 녹화한 api의 1071번(이정후 트레이드설)은 같은 이야기 두 건(1070·1055)과 다른 소식 세 건이 온다. 1104번은 이야기가 없는 기사다
test("같은 이야기 기사는 카드 하나로 묶고, 가장 최근 기사 한 건과 다른 소식을 보인다", async ({ page }) => {
  await page.goto("/news/1071");
  const related = page.getByRole("region", { name: "관련 기사" });

  await expect(related.getByRole("heading", { level: 3 })).toHaveText([/^이정후 트레이드설\s*전체 보기$/, "다른 소식"]);
  const articles = related.locator("a[href^='/news/']");
  await expect(articles).toHaveCount(4);
  for (const [i, id] of [1070, 1104, 1083, 1069].entries()) {
    await expect(articles.nth(i)).toHaveAttribute("href", `/news/${id}`);
  }
  await expect(related.getByRole("link", { name: "이정후 기사 전체 보기" })).toHaveAttribute("href", `/news?${new URLSearchParams({ player: "이정후" })}`);

  await related.getByRole("link", { name: /^이정후 트레이드설/ }).first().click();

  await expect.poll(() => new URL(page.url()).searchParams.get("story")).toBe("이정후 트레이드설");
  expect(new URL(page.url()).searchParams.get("player")).toBe("이정후");
});

test("이야기가 없는 기사는 관련 기사를 묶지 않고 늦은 순으로 둔다", async ({ page }) => {
  await page.goto("/news/1104");
  const related = page.getByRole("region", { name: "관련 기사" });

  await expect(related.locator("a[href^='/news/']")).toHaveCount(5);
  await expect(related.getByRole("heading", { level: 3 })).toHaveCount(0);
});
