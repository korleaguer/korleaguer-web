import { expect, type Page } from "@playwright/test";

// 화면 시험 여러 곳이 함께 쓰는 준비(이슈 #623·#630)

/** 시험하는 화면. 녹화 파일(api-recording.json)에 응답이 있는 곳만 둔다 */
export const PAGES = ["/", "/players", "/players/1", "/news", "/news/1071", "/records", "/videos", "/moves", "/moves/1", "/my"];

/** 화면을 열고 네트워크가 조용해질 때까지 기다린다 */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

/** 앱 큰 글씨(글자 2배, 웹이 따르는 최대)로 연다. 앱(korleaguer-app)이 문서를 그리기 전에 넣는 것과 같다(app/src/lib/site.ts appBootScript) */
export async function withBigFont(page: Page) {
  await page.addInitScript(() => {
    const mark = () => {
      const root = document.documentElement;
      if (!root) return false;
      root.setAttribute("data-app", "android");
      root.style.setProperty("--app-font-scale", "2");
      return true;
    };
    if (!mark()) new MutationObserver((_, o) => mark() && o.disconnect()).observe(document, { childList: true });
  });
}

/**
 * 누르면 아래 창이 열리는 것(trigger)을 눌러 창을 열고, 창 안 내용이 다 올 때까지 기다린다. 불러오는 중(aria-busy)이나
 * 오류 안내(role=alert)가 남아 있으면 창 안을 재지 못한 채 통과하므로 실패로 본다. ready를 주면 그 요소가 보일 때까지 본다
 */
export async function openSheet(page: Page, trigger: string, ready?: string) {
  await page.locator(trigger).first().click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet).toHaveCount(1);
  if (ready) await expect(sheet.locator(ready).first()).toBeVisible();
  await expect(sheet.locator("[aria-busy=true], [role=alert]")).toHaveCount(0);
}

/** 선수 경기 달력 창: 끝난 경기를 열어 타석 줄과 타석마다 영상 단추가 나온 것까지 본다(녹화에 경기 상세 응답이 있다) */
export const GAME_SHEET = { path: "/players/1", trigger: "button[data-day]", ready: "button[aria-label$='영상 보기']" };
