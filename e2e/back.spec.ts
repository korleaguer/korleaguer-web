import { expect, test, type Page } from "@playwright/test";

// 아래 창은 주소 기록을 하나 쌓아 뒤로 가기(안드로이드 뒤로 버튼 포함)로 닫힌다. 이 동작은 버그가 여러 번 났던 곳이라
// (#256·#325·#525·#555) 사람이 매번 눌러 보지 않게 시험으로 지킨다(이슈 #623)

const openSheet = (page: Page) => page.locator("dialog[open]");

async function load(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test("홈 성적표 창은 뒤로 가기로 닫히고 홈에 남는다", async ({ page }) => {
  await load(page, "/");
  await page.locator("[data-report-row]").first().click();
  await expect(openSheet(page)).toHaveCount(1);

  await page.goBack();

  await expect(openSheet(page)).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("홈 성적표 창을 닫기와 Esc로 겹쳐 닫아도 뒤로 가기는 한 번만 한다", async ({ page }) => {
  // 두 번 가면 홈을 떠난다(이슈 #325 리뷰). 앞에 다른 화면을 두어 떠나면 알 수 있게 한다
  await load(page, "/news");
  await load(page, "/");
  await page.locator("[data-report-row]").first().click();
  await expect(openSheet(page)).toHaveCount(1);

  await openSheet(page).getByRole("button", { name: "닫기" }).click();
  await page.keyboard.press("Escape");

  await expect(openSheet(page)).toHaveCount(0);
  // 방어가 없으면 두 번째 뒤로 가기가 조금 뒤에 앞 화면(/news)으로 옮긴다. 느린 CI에서도 그 일이 끝날 만큼 기다린다
  await page.waitForTimeout(1500);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("선수 경기 달력 창은 주소에 경기를 적고, 뒤로 가기로 닫으면 주소에서 뺀다", async ({ page }) => {
  await load(page, "/players/1");
  await page.locator("button[data-day]").first().click();
  await expect(openSheet(page)).toHaveCount(1);
  await expect(page).toHaveURL(/[?&]game=\d+/);

  await page.goBack();

  await expect(openSheet(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]game=/);
  expect(new URL(page.url()).pathname).toBe("/players/1");
});

test("경기 주소로 바로 들어오면 창이 열려 있고, 닫으면 주소에서 경기만 뺀다", async ({ page }) => {
  await load(page, "/players/1");
  await page.locator("button[data-day]").first().click();
  const url = page.url();
  // 창 안 영상이 계속 내려받아 네트워크가 조용해지지 않는다. 창이 열리기(화면이 살아나 주소대로 연다)를 기다린다
  await page.goto(url);
  await expect(openSheet(page)).toHaveCount(1);

  await openSheet(page).getByRole("button", { name: "닫기" }).click();

  await expect(openSheet(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]game=/);
  expect(new URL(page.url()).pathname).toBe("/players/1");
});

test("선수 경기 달력 창에서 앞뒤 경기로 넘겨도 기록은 하나라 뒤로 가기 한 번에 닫힌다", async ({ page }) => {
  await load(page, "/players/1");
  await page.locator("button[data-day]").first().click();
  await expect(openSheet(page)).toHaveCount(1);
  const first = page.url();
  await openSheet(page).getByRole("button", { name: "다음 경기" }).click();
  await expect(page).not.toHaveURL(first);

  await page.goBack();

  await expect(openSheet(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]game=/);
  expect(new URL(page.url()).pathname).toBe("/players/1");
});

test("선수 경기 달력 창을 닫기와 Esc로 겹쳐 닫아도 뒤로 가기는 한 번만 한다", async ({ page }) => {
  await load(page, "/news");
  await load(page, "/players/1");
  await page.locator("button[data-day]").first().click();
  await expect(openSheet(page)).toHaveCount(1);

  await openSheet(page).getByRole("button", { name: "닫기" }).click();
  await page.keyboard.press("Escape");

  await expect(openSheet(page)).toHaveCount(0);
  // 두 번 닫히면 두 번째 뒤로 가기가 조금 뒤에 앞 화면(/news)으로 옮긴다. 지금은 창 닫기(useSheetDrag)와 GameCalendar 두 곳이
  // 한 번만 닫게 막는다(이슈 #622). 어느 쪽이 막든 쓰는 사람이 겪는 결과를 지킨다
  await page.waitForTimeout(1500);
  expect(new URL(page.url()).pathname).toBe("/players/1");
});
