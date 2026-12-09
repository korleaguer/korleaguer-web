// 영상을 미리 받을 양을 회선에 따라 고르는 도우미(이슈 #551). 모바일 데이터를 아끼려고 쓴다.

import { useSyncExternalStore } from "react";

/**
 * 다음 영상을 미리 받을 양.
 * - "full": 끝까지(와이파이·유선, 회선을 모르는 PC)
 * - "first": 첫 조각만(약 6초, 2~4MB. 모바일 데이터, 회선을 모르는 휴대폰·태블릿)
 * - "none": 받지 않는다(데이터 절약 모드)
 */
export type PreloadAmount = "full" | "first" | "none";

/**
 * 앱(korleaguer-app)이 회선이 바뀔 때마다 window.KORLeaguerApp.network를 고치고 보내는 이벤트.
 * 값은 "wifi" | "cellular" | "other"이고, 앱 저장소 src/lib/site.ts(networkScript)와 같아야 한다. 옛 앱은 값을 넣지 않는다
 */
export const APP_NETWORK_EVENT = "korleaguer:network";

/** 브라우저가 알려 주는 회선 정보(Network Information API). 크롬·안드로이드에만 있고 사파리에는 없다 */
type Connection = EventTarget & { type?: string; saveData?: boolean };

function connection(): Connection | undefined {
  return (navigator as Navigator & { connection?: Connection }).connection;
}

/** 앱이 알려 준 회선 종류. 앱 밖이거나 옛 앱이면 undefined */
function appNetwork(): string | undefined {
  const value = (window as Window & { KORLeaguerApp?: { network?: unknown } }).KORLeaguerApp?.network;
  return typeof value === "string" ? value : undefined;
}

/**
 * 지금 회선에서 다음 영상을 얼마나 미리 받을지. 브라우저에서만 부른다.
 * 회선 종류는 앱이 알려 준 값을 먼저 보고, 없으면 브라우저 값(크롬·안드로이드)을 본다. 아이폰 사파리처럼 둘 다 없으면
 * 손가락으로 누르는 기기(휴대폰·태블릿)는 모바일 데이터일 수 있어 첫 조각만, PC는 끝까지 받는다
 */
export function preloadAmount(): PreloadAmount {
  const conn = connection();
  if (conn?.saveData) return "none";
  const type = appNetwork() ?? conn?.type;
  if (type === "wifi" || type === "ethernet") return "full";
  if (type === "cellular") return "first";
  return window.matchMedia("(pointer: coarse)").matches ? "first" : "full";
}

function subscribe(onChange: () => void): () => void {
  const conn = connection();
  conn?.addEventListener("change", onChange);
  window.addEventListener(APP_NETWORK_EVENT, onChange);
  return () => {
    conn?.removeEventListener("change", onChange);
    window.removeEventListener(APP_NETWORK_EVENT, onChange);
  };
}

/** 서버는 회선을 몰라 아끼는 쪽(첫 조각만)으로 본다. 미리 받기는 브라우저에서 화면을 이어받은 뒤에 정한다 */
const onServer = (): PreloadAmount => "first";

/** 다음 영상을 미리 받을 양(preloadAmount). 회선이 바뀌면(와이파이 ↔ 모바일 데이터) 다시 고른다 */
export function usePreloadAmount(): PreloadAmount {
  return useSyncExternalStore(subscribe, preloadAmount, onServer);
}
