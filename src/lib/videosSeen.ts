// 영상 메뉴에서 이 기기가 본 영상(이슈 #642). 가입 없이 이 기기 쿠키에 둔다(뉴스 본 때 lib/newsSeen.ts와 같은 방식).
// 서버가 첫 화면부터 안 본 영상을 앞에 세워 그리게 하려고 기기 저장소(localStorage)가 아니라 쿠키를 쓴다. 브라우저에서
// 순서를 정하면 첫 영상이 떴다가 다른 영상으로 바뀐다. 쿠키는 /videos 요청에만 붙는다.
// 값 모양: 영상마다 글자 셋을 본 순서대로 이어 붙인다("aB3x_9…"). 쿠키 하나는 4,096바이트까지라 최근에 본 1,200편만 남긴다.
import type { GameHighlight } from "@/lib/api";
import { videoShareId } from "@/lib/videoHosts";

export const VIDEOS_SEEN_COOKIE = "kl_videos_seen";
/** 쿠키 수명: 1년 */
const MAX_AGE = 60 * 60 * 24 * 365;
const MAX_SEEN = 1200;

type Media = Pick<GameHighlight, "hlsUrl" | "mp4Url">;

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/**
 * 영상 한 편을 가리키는 글자 셋(공유 번호의 아래 18비트, 약 26만 가지). 영상이 천 편쯤이라 드물게 두 편이 같을 수 있다.
 * 그때는 안 본 영상 하나가 뒤로 갈 뿐이다
 */
export function seenCode(media: Media): string {
  const hash = parseInt(videoShareId(media), 36);
  return DIGITS[(hash >> 12) & 63] + DIGITS[(hash >> 6) & 63] + DIGITS[hash & 63];
}

/** 쿠키 값 → 본 영상. 쿠키가 없거나 모양이 이상하면 본 영상이 없는 것으로 본다 */
export function parseVideosSeen(value: string | undefined): string[] {
  return value !== undefined && /^[\w-]+$/.test(value) ? (value.match(/.{3}/g) ?? []) : [];
}

/** 안 본 영상을 앞에, 본 영상을 뒤에. 두 묶음 모두 받은 순서(서버의 장면 순)를 지킨다. 모두 봤으면 처음 순서 그대로다 */
export function unseenFirst<T extends { highlight: Media }>(videos: readonly T[], seen: readonly string[]): T[] {
  const codes = new Set(seen);
  const isSeen = (v: T) => codes.has(seenCode(v.highlight));
  return [...videos.filter((v) => !isSeen(v)), ...videos.filter(isSeen)];
}

/** 이 기기가 본 영상(브라우저에서만) */
export function readVideosSeen(): string[] {
  const cookie = document.cookie.split("; ").find((c) => c.startsWith(`${VIDEOS_SEEN_COOKIE}=`));
  return parseVideosSeen(cookie?.slice(VIDEOS_SEEN_COOKIE.length + 1));
}

/** 이 영상을 본 것으로 남긴다(브라우저에서만). 다시 본 영상은 가장 최근 자리로 옮긴다 */
export function markVideoSeen(media: Media): void {
  // 다른 주소에서는 이 쿠키(Path=/videos)가 보이지 않아, 여기서 쓰면 그동안의 기록을 이 영상 하나로 덮어쓴다
  if (window.location.pathname !== "/videos") return;
  const code = seenCode(media);
  const seen = [...readVideosSeen().filter((c) => c !== code), code].slice(-MAX_SEEN);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VIDEOS_SEEN_COOKIE}=${seen.join("")}; Path=/videos; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
}
