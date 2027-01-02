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
