import { expect, test } from "@playwright/test";

// 선수 페이지 숫자 칸 순서(이슈 #685): 시즌 성적과 경기 기록이 팀·한국인 통산 기록보다 먼저다
test("선수 페이지는 시즌 성적, 경기 기록, 팀, 한국인 통산 기록 순이다", async ({ page }) => {
  await page.goto("/players/1");
  await expect(page.locator("#korean-records-title")).toBeVisible();
  const ids = await page.locator("main h2[id]:visible").evaluateAll((els) => els.map((el) => el.id));
  const wanted = ["season-title", "games-title", "team-title", "korean-records-title"];
  expect(ids.filter((id) => wanted.includes(id))).toEqual(wanted);
});

test("MLB 중 위치와 시즌별 기록은 시즌 성적 칸 안에서 창으로 열린다", async ({ page }) => {
  await page.goto("/players/1");
  const season = page.locator("section[aria-labelledby='season-title']");
  for (const name of [/^MLB 타자 중에서/, /^시즌별 기록/]) {
    await season.getByRole("button", { name }).click();
    const sheet = page.getByRole("dialog", { name });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  }
});
