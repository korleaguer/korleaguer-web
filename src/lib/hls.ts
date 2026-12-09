let native: boolean | undefined;

/**
 * HLS 영상을 어느 길로 틀지(영상 메뉴와 경기 상세 창, 이슈 #512). 아이폰이면 "native"(기기 내장 HLS), 아니면 undefined(hls.js).
 *
 * 아이폰은 고전 MediaSource가 없고 ManagedMediaSource만 있어서 hls.js가 그쪽으로 영상을 넣는다. 그런데 실제 아이폰 앱에서
 * 이 길로는 쇼츠가 아예 재생되지 않았다(12-09, 시뮬레이터에서는 재생됨). iOS 27의 ManagedMediaSource가 재생 시작 직후 멈추는 보고가 있고
 * hls.js 없이도 재현된다(video-dev/hls.js#8177). 아이폰은 HLS를 스스로 틀 수 있으니 그 길로 보낸다.
 * 고전 MediaSource가 있는 PC·안드로이드·아이패드는 hls.js 그대로다(540p 상한을 지킨다. 기기 내장 HLS는 상한을 따르지 않는다).
 */
export function hlsPlayback(): "native" | undefined {
  if (typeof window === "undefined") return undefined;
  native ??=
    !("MediaSource" in window) && document.createElement("video").canPlayType("application/vnd.apple.mpegurl") !== "";
  return native ? "native" : undefined;
}
