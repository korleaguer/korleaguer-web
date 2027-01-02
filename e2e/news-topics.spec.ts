import { expect, test, type Page } from "@playwright/test";
import { appendPage, playersSeenIn, renewList } from "../src/lib/newsTopics";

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
  const row = day(page, "12월 12일(토)").locator("a[href='/news/1088']");
  await expect(row).toBeVisible();
  // 머리줄과 날짜가 다르므로 시각에 날짜를 붙인다
  await expect(row).toContainText("13일 00:10");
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

/** '기사 더 보기' 응답(서버 함수)에서 기사 목록을 바꿔 준다. edit은 몇 번째로 눌렀는지(0부터)와 원래 응답을 받는다 */
async function editMore(page: Page, edit: (value: MorePage, call: number) => MorePage) {
  let first: { headers: Record<string, string>; body: string } | null = null;
  let call = 0;
  await page.route(/\/news$/, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    if (!first) {
      const response = await route.fetch();
      first = { headers: response.headers(), body: await response.text() };
    }
    const at = call++;
    // 응답은 줄마다 '번호:JSON'이고, 기사 목록이 든 줄만 바꾼다
    const body = first.body
      .split("\n")
      .map((line) => {
        const found = /^(\w+):(\{.*"items":.*\})$/.exec(line);
        return found ? `${found[1]}:${JSON.stringify(edit(JSON.parse(found[2]), at))}` : line;
      })
      .join("\n");
    await route.fulfill({ status: 200, headers: first.headers, body });
  });
}

interface MorePage {
  ok: boolean;
  items: { id: number; story?: string | null; day: string }[];
  next: string | null;
}

test("새로 받은 첫 기사가 보이던 날짜의 주제 카드 안에 들어가면 그날 맨 위 링크로 포커스가 간다", async ({ page }) => {
  await editMore(page, (more) => ({
    ...more,
    items: more.items.map((n, i) => (i === 0 ? { ...n, story: "이정후 트레이드설", day: "2026-12-08" } : n)),
  }));
  await load(page, "/news");
  await page.getByRole("button", { name: /더 보기/ }).focus();
  await page.keyboard.press("Enter");

  await expect(day(page, "12월 8일(화)").getByRole("link", { name: "이정후 트레이드설 기사 3건" })).toBeFocused();
});

test("마지막 쪽에 새 기사가 없으면 보이는 마지막 기사로 포커스가 간다", async ({ page }) => {
  // 첫 번째는 한 이야기 기사 두 건만(둘째 제목은 휴대폰에서 숨는다), 두 번째는 같은 두 건을 마지막 쪽으로 준다
  await editMore(page, (more, call) => ({
    ...more,
    items: more.items.filter((n) => n.id === 1035 || n.id === 1032),
    next: call === 0 ? "2026-12-07T00:00:00Z_1032" : null,
  }));
  await load(page, "/news");
  const more = page.getByRole("button", { name: /더 보기/ });
  await more.focus();
  await page.keyboard.press("Enter");
  const topic = day(page, "12월 7일(월)");
  await expect(topic.getByRole("link", { name: "이정후 최악 계약 기사 2건" })).toBeFocused();

  await more.focus();
  await page.keyboard.press("Enter");

  await expect(more).toHaveCount(0);
  await expect(topic.locator("a[href='/news/1035']")).toBeFocused();
});

test("더 보기로 받은 날짜의 주제 카드를 눌렀다가 뒤로 가면 받아 둔 목록과 보던 자리로 돌아온다", async ({ page }) => {
  await load(page, "/news");
  await page.getByRole("button", { name: /더 보기/ }).click();
  const topic = day(page, "12월 7일(월)").getByRole("link", { name: "이정후 최악 계약 기사 7건" });
  await topic.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await topic.click();
  await expect.poll(() => new URL(page.url()).searchParams.get("story")).toBe("이정후 최악 계약");
  await expect(page.getByRole("heading", { name: "그 밖의 소식" })).toHaveCount(0);

  await page.goBack();

  await expect(topic).toBeInViewport();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(5);
});

test("새로 받은 첫 쪽이 덮는 날짜는 새 것만 쓰고, 앞 날짜는 받아 둔 것을 잇는다", () => {
  const row = (id: number, date: string) => ({ id, url: `https://example.com/${id}`, day: date });
  const ids = (list: { rows: { id: number }[] }) => list.rows.map((n) => n.id);
  // 같은 기사 묶음의 대표가 1번에서 2번으로 바뀌었다
  const shown = { rows: [row(1, "2026-12-13"), row(3, "2026-12-12"), row(4, "2026-12-11")], next: "뒤" };
  const renewed = renewList({ rows: [row(2, "2026-12-13"), row(3, "2026-12-12")], next: "앞" }, shown, true);
  expect(ids(renewed)).toEqual([2, 3, 4]);
  expect(renewed.next).toBe("뒤");

  // 첫 쪽이 꽉 차 마지막 날이 잘렸으면 그날 받아 둔 줄을 버리지 않는다
  const full = Array.from({ length: 100 }, (_, i) => row(1000 + i, "2026-12-13"));
  expect(renewList({ rows: full, next: "앞" }, { rows: [...full, row(1, "2026-12-13")], next: null }, true).rows).toHaveLength(101);

  // 겹치는 기사가 없으면 사이 날짜가 비므로 첫 쪽부터 다시 보인다
  const later = { rows: [row(9, "2026-12-16")], next: "앞" };
  expect(renewList(later, shown, true)).toEqual(later);
  expect(renewList(later, shown, false)).toEqual(later);
});

test("더 받는 사이 목록이 첫 쪽부터 다시 보이면 옛 자리에서 받은 쪽을 잇지 않는다", () => {
  const row = (id: number) => ({ id, url: `https://example.com/${id}` });
  const page = { rows: [row(1)], next: null };

  expect(appendPage({ rows: [row(2)], next: "옛 자리" }, "옛 자리", page)).toEqual({ rows: [row(2), row(1)], next: null });
  const renewed = { rows: [row(9)], next: "새 자리" };
  expect(appendPage(renewed, "옛 자리", page)).toBe(renewed);
});

test("가장 최근 기사가 주제 카드에 가려진 선수는 본 것으로 세지 않는다", () => {
  const row = (who: string, story: string | null) => ({ who: [who], story, day: "2026-12-13" });
  expect(
    playersSeenIn([row("이정후", "키움 복귀설"), row("김혜성", "키움 복귀설"), row("김혜성", null), row("김하성", "김하성 계약")]),
  ).toEqual(["이정후", "김하성"]);
});

test("PC 주제 카드 오른쪽 제목에도 새 기사 표시가 붙는다", async ({ page, context, baseURL }) => {
  // 김하성 기사를 12월 13일 10시까지 본 기기. 오른쪽 두 제목 가운데 11:20 기사만 새 기사다
  const seen = Date.parse("2026-12-13T10:00:00+09:00") / 1000;
  await context.addCookies([{ name: "kl_news_seen", value: `${encodeURIComponent("김하성")}:${seen}`, url: baseURL }]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await load(page, "/news");

  const sunday = day(page, "12월 13일(일)");
  await expect(sunday.locator("a[href='/news/1117']")).toContainText("새 기사");
  await expect(sunday.locator("a[href='/news/1093']")).toContainText("새 기사");
  await expect(sunday.locator("a[href='/news/1091']")).not.toContainText("새 기사");
});
