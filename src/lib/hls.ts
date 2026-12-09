let native: boolean | undefined;

/**
 * HLS 영상을 어느 길로 틀지(영상 메뉴와 경기 상세 창, 이슈 #512). Apple 기기면 "native"(기기 내장 HLS), 아니면 undefined(hls.js).
 *
 * hls.js는 ManagedMediaSource가 있으면 그쪽으로 영상을 넣는다(아이폰, 아이패드, 맥 Safari). 그런데 실제 아이폰 앱에서 이 길로는
 * 쇼츠가 아예 재생되지 않았다(12-09, 시뮬레이터에서는 재생됨). iOS 27의 ManagedMediaSource가 재생 시작 직후 멈추는 보고가 있고
 * hls.js 없이도 재현된다(video-dev/hls.js#8177). 이 기기들은 HLS를 스스로 틀 수 있으니 그 길로 보낸다.
 * 크롬·안드로이드 등은 hls.js 그대로다. 기기 내장 HLS는 540p 상한(maxAutoResolution)을 따르지 않고 화질을 스스로 고른다.
 */
export function hlsPlayback(): "native" | undefined {
  if (typeof window === "undefined") return undefined;
  native ??=
    "ManagedMediaSource" in window &&
    document.createElement("video").canPlayType("application/vnd.apple.mpegurl") !== "";
  return native ? "native" : undefined;
}
