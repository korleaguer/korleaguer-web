import type { Page } from "@playwright/test";

// 화면 시험 여러 곳이 함께 쓰는 준비(이슈 #623·#630)

/** 시험하는 화면. 녹화 파일(api-recording.json)에 응답이 있는 곳만 둔다 */
export const PAGES = ["/", "/players", "/players/1", "/news", "/records", "/videos", "/moves", "/moves/1", "/my"];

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
