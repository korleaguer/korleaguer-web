// MLB 영상·사진 서버와의 연결을 미리 맺는 도우미(이슈 #551). 데이터는 받지 않고 연결(DNS·TLS)만 연다.

import { preconnect } from "react-dom";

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
