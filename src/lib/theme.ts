// 밝은·어두운 화면 고르기(이슈 #682). 고른 적이 없으면 기기 설정(prefers-color-scheme)을 따르고, 고르면 <html data-theme>이 이긴다.
// 색은 globals.css의 dark 변형이 이 표시를 보고 정한다.
// 앱 안에서는 고른 값을 앱이 맡는다. 앱이 창의 밝기를 바꾸면 웹뷰의 prefers-color-scheme가 따라와서 웹은 표시도 저장도 하지 않는다
// (ThemeButton이 앱에 알리기만 한다).

type Theme = "light" | "dark";

/** 이 기기에서 고른 화면. 기기 설정과 같은 쪽을 고르면 지운다(다시 기기 설정을 따른다) */
export const THEME_KEY = "kl_theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** 저장해 둔 값을 <html>에 붙인다. 없거나 모르는 값이면 떼서 기기 설정을 따른다 */
export function applySavedTheme(): void {
  let saved: string | null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    // 기기 저장소를 막은 브라우저: 이 화면에서 고른 것을 그대로 둔다
    return;
  }
  if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
  else delete document.documentElement.dataset.theme;
}

/** 지금 보이는 화면의 반대로 바꾸고 이 기기에 남긴다 */
export function toggleTheme(): void {
  const root = document.documentElement;
  const system = systemTheme();
  const next: Theme = (root.dataset.theme ?? system) === "dark" ? "light" : "dark";
  const followSystem = next === system;
  if (followSystem) delete root.dataset.theme;
  else root.dataset.theme = next;
  try {
    if (followSystem) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch {
    // 기기 저장소를 막은 브라우저면 이 화면에서만 바뀐다
  }
}

/** 앱이 창의 밝기를 바꾸기를 기다리는 가장 긴 시간. 앱이 기기 설정을 확인하느라 0.3초 늦을 수 있다(korleaguer-app themeChoice.ts) */
const APP_WAIT_MS = 700;

/** 앱에 바꿔 달라고 한 뒤(ask) 웹뷰의 밝기가 실제로 바뀔 때까지 기다린다. 늦으면 그만 기다린다 */
export async function waitForAppTheme(ask: () => void): Promise<void> {
  const before = systemTheme();
  const deadline = performance.now() + APP_WAIT_MS;
  ask();
  // 겹쳐 넘기는 동안은 화면 그리기가 멈춰 matchMedia의 change 이벤트가 오지 않는다. 그래서 값을 직접 다시 읽는다
  while (systemTheme() === before && performance.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 16));
}

/**
 * 바꾸기 전 화면과 바꾼 화면을 겹쳐 부드럽게 넘긴다(길이·곡선은 globals.css의 ::view-transition). 색 하나하나에 transition을 걸면
 * 요소마다 따로 물들고 모든 화면의 그리기가 무거워져서, 브라우저가 화면 두 장을 겹치는 View Transitions를 쓴다.
 * 지원하지 않는 브라우저와 '동작 줄이기'에서는 바로 바꾼다
 */
export function fadeTheme(change: () => void | Promise<void>): void {
  if (!("startViewTransition" in document) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    void change();
    return;
  }
  // 넘기는 중에 또 누르면 앞 효과는 건너뛴다(ready가 거절된다). 색은 그대로 바뀐다
  document.startViewTransition(change).ready.catch(() => {});
}
