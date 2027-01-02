import { THEME_KEY } from "@/lib/theme";

/**
 * 고른 화면(밝게·어둡게)을 첫 그림 전에 <html data-theme>으로 붙인다. React가 붙은 뒤에 하면 기기 설정 색이 잠깐 보였다 바뀐다.
 * 그래서 head 안 인라인 스크립트다. 하는 일은 lib/theme.ts의 applySavedTheme과 같다
 */
const SCRIPT = `try {
  var theme = localStorage.getItem(${JSON.stringify(THEME_KEY)});
  if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
} catch (e) {}`;

export default function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
