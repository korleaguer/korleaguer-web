import { devices, expect, test } from "@playwright/test";

// PC 영상 메뉴 오른쪽 목록의 스크롤 막대. 화면 없는 브라우저는 막대를 숨기므로 이 파일만 보이게 켜고, 휴대폰이 아닌 PC로 연다
test.use({
  userAgent: devices["Desktop Chrome"].userAgent,
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  viewport: { width: 1280, height: 800 },
  launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
});

test("PC 영상 목록은 브라우저 기본 막대 대신 우리 막대로 스크롤한다", async ({ page }) => {
  await page.route(/\.(m3u8|mp4)(\?|$)/, () => {});
  await page.goto("/videos");
  const list = page.getByRole("navigation", { name: "영상 목록" });
  await expect(list.getByRole("button").nth(20)).toBeAttached();

  // html의 scrollbar-color를 물려받으면 우리 모양(12px)이 통째로 무시되고 기본 막대(15px)로 돌아간다
  expect(await list.evaluate((el: HTMLElement) => el.offsetWidth - el.clientWidth - el.clientLeft)).toBe(12);

  // 손잡이를 잡아 끌어도 움직인다
  const box = (await list.boundingBox())!;
  const x = box.x + box.width - 6;
  await page.mouse.move(x, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(x, box.y + 220, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
});
