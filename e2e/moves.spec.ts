import { expect, test } from "@playwright/test";

// 이적 소식: 무슨 소식인지 한 문장으로 보이고, 거론 팀이 없을 때 뜻 없는 '?'를 두지 않는다.
// 녹화한 api에서 이정후(1)는 시애틀이 거론된 트레이드설이고, 김혜성(2)·송성문(4)은 거론 팀이 없는 소식이 있다
test("선수 페이지 이적 소식 카드는 무슨 소식인지 한 문장으로 말한다", async ({ page }) => {
  await page.goto("/players/1");
  const card = page.locator("main a[href='/moves/1']");
  await expect(card).toContainText("시애틀이 외야 보강 후보로");
  await expect(card).toContainText("샌프란시스코에서 시애틀");
});

for (const path of ["/moves", "/moves/2"]) {
  test(`${path} 에는 거론 팀이 없는 소식에 '?'가 없다`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.locator("main a[href^='/moves/'], main a[href^='/news/']").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("?", { exact: true })).toHaveCount(0);
  });
}

test("전체 이적 소식은 홈 카드에 나온 소식에 같은 한 문장을 보인다", async ({ page }) => {
  await page.goto("/moves");
  // 김혜성은 팀 영입(12-13)이 더 최근이지만 홈 카드의 소식은 방출설(12-11)이라, 문장도 방출설 줄에 둔다
  await expect(page.locator("main a[href='/moves/2?g=RELEASE_RUMOR.']")).toContainText("로스터에서 자리를 잃을 가능성이 가장 높다고 다저스웨이가 보도했다.");
  await expect(page.locator("main a[href='/moves/2?g=TEAM_ADDITION.']")).not.toContainText("다저스웨이");
  await expect(page.locator("main a[href='/moves/1?g=TRADE_RUMOR.SEA']")).toContainText("시애틀이 외야 보강 후보로");
});

test("PC 홈 이적 소식 카드는 문장을 자르지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const sentence = page.locator("a[href='/moves/1']").getByText("시애틀이 외야 보강 후보로");
  await expect(sentence).toBeVisible();
  // 세 칸이라 좁아서 두 줄(45px)을 넘는다. 잘리면 보이는 높이가 글 높이보다 작다
  const { shown, full } = await sentence.evaluate((el) => ({ shown: el.clientHeight, full: el.scrollHeight }));
  expect(full).toBeGreaterThan(50);
  expect(shown).toBe(full);
});
