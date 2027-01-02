"use client"; // 누르면 <html> 표시와 기기 저장소를 바꿔서 클라이언트 컴포넌트다.

import { useLayoutEffect } from "react";
import { appHas, postToApp, useAppFeature } from "@/lib/app";
import { applySavedTheme, fadeTheme, THEME_KEY, toggleTheme, waitForAppTheme } from "@/lib/theme";

/**
 * 머리글의 밝은·어두운 화면 바꾸기(이슈 #682). 누르면 바뀔 쪽 그림을 보인다: 밝을 때 달, 어두울 때 해.
 * 그림과 이름은 CSS(dark 변형)로 갈라서 화면을 이어받을 때 깜빡이지 않는다.
 * 앱(웹뷰) 안에서는 앱 전체를 함께 바꾸는 앱("theme" 기능)에서만 보인다. 그 기능이 없는 옛 앱은 아래 탭·상태 막대가 기기 설정만 따라서
 * 웹만 바꾸면 위아래 색이 어긋난다.
 */
export default function ThemeButton() {
  const appTheme = useAppFeature("theme");
  useLayoutEffect(() => {
    // React가 <html>을 새로 그려 표시가 지워졌으면(오류 화면을 거친 이동) 다시 붙인다
    applySavedTheme();
    // 다른 탭에서 바꾸면 따라 바꾼다(key가 null이면 저장소를 모두 비운 것)
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === null) applySavedTheme();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <button
      type="button"
      onClick={() => fadeTheme(appHas("theme") ? () => waitForAppTheme(() => postToApp({ type: "toggle-theme" })) : toggleTheme)}
      // 누르는 자리 44px, 그림 20px. 옆 사람 원처럼 px로 둬서 큰 글씨에도 머리글 자리를 더 먹지 않는다
      className={`press grid size-[44px] shrink-0 place-items-center rounded-full text-muted hover:text-foreground ${appTheme ? "" : "in-app:hidden"}`}
    >
      <span className="dark:hidden">
        <svg {...ICON}>
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
        </svg>
        <span className="sr-only">어두운 화면으로 바꾸기</span>
      </span>
      <span className="hidden dark:inline">
        <svg {...ICON}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </svg>
        <span className="sr-only">밝은 화면으로 바꾸기</span>
      </span>
    </button>
  );
}

const ICON = {
  "aria-hidden": true,
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
