// MLB 영상 도우미: 영상 서버와의 연결을 미리 맺기(이슈 #551, 데이터는 받지 않고 연결만 연다)와 영상 한 편의 공유 번호(이슈 #626).

import { preconnect } from "react-dom";
import type { GameHighlight } from "@/lib/api";

/**
 * 영상 메뉴가 받는 MLB 서버. 하이라이트 HLS(mlb-cuts-diamond), MP4(bdata-producedclips), 대표 사진(img.mlbstatic.com).
 * 12-10 운영 /videos의 주소가 모두 이 셋이다. 서버가 바뀌어도 영상 화면은 그대로 돌고, 미리 연결만 빗나간다
 */
const MEDIA_HOSTS = ["https://mlb-cuts-diamond.mlb.com", "https://bdata-producedclips.mlb.com"];
const IMAGE_HOST = "https://img.mlbstatic.com";

/**
 * 영상 메뉴로 가려고 누르기 시작할 때 부른다. MLB 서버는 한국 요청을 미국 서부에서 보내 처음 연결에만 0.45초쯤 든다(12-10 실측).
 * 영상 화면을 받는 동안 연결을 미리 열어 두면 첫 영상이 그만큼 빨리 온다. 영상 조각은 hls.js가 다른 사이트 요청(CORS)으로 받아 crossOrigin 연결을 연다.
 * React가 같은 주소는 한 번만 넣는다
 */
export function preconnectVideoHosts(): void {
  for (const host of MEDIA_HOSTS) preconnect(host, { crossOrigin: "anonymous" });
  preconnect(IMAGE_HOST);
}

/**
 * 영상 한 편의 공유 번호(이슈 #626): 영상 주소(HLS, 없으면 MP4)를 줄인 짧은 글자(FNV-1a 32비트 → 36진수, 7자 안팎).
 * 공유 주소 /videos?v=<번호>가 이 값으로 그 영상을 찾는다. 서버 응답에 영상 번호가 없어서 영상 주소에서 만든다.
 * 영상 주소는 MLB가 영상마다 따로 붙여 바뀌지 않는다. 같은 영상이 두 선수 몫으로 오면 번호도 같다(영상 메뉴 '전체'는 하나만 둔다).
 * 2026 운영 영상 179편이 모두 다른 번호다
 */
export function videoShareId(highlight: Pick<GameHighlight, "hlsUrl" | "mp4Url">): string {
  const key = highlight.hlsUrl ?? highlight.mp4Url ?? "";
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
