// 밝은·어두운 화면 고르기(이슈 #682). 고른 적이 없으면 기기 설정(prefers-color-scheme)을 따르고, 고르면 <html data-theme>이 이긴다.
// 색은 globals.css의 dark 변형이 이 표시를 보고 정한다.
// 앱 안에서는 고른 값을 앱이 맡는다. 앱이 창의 밝기를 바꾸면 웹뷰의 prefers-color-scheme가 따라와서 웹은 표시도 저장도 하지 않는다.
import { appHas, postToApp } from "@/lib/app";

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

/** 지금 보이는 화면의 반대로 바꾸고 이 기기에 남긴다. 앱 안이면 앱에 맡긴다 */
export function toggleTheme(): void {
  if (appHas("theme")) {
    postToApp({ type: "toggle-theme" });
    return;
  }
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
