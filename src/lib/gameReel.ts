// 한 경기를 이어 보는 순서(사용자 2027-01-02 시안 3안, 이슈 #693): 우리 선수 장면들 → 경기 전체 하이라이트(MLB, 2~4분).
// 선수 페이지 '최근 경기 하이라이트' 카드와 영상 메뉴(/videos?player=&game=)가 같은 규칙을 쓴다.
import type { GameHighlight, GameRecap, VideoItem } from "@/lib/api";

/** 이보다 긴 영상은 여러 장면을 모은 것이나 인터뷰라 뺀다(초). 경기 하이라이트와 장면이 겹친다 */
const SCENE_MAX_SEC = 60;
/** 같은 장면을 다른 각도(필드 뷰)나 한국어 중계로 다시 보여 주는 영상(MLB 영어 제목) */
const REPEATED = /\bfield view\b|\bkorean (call|broadcast|reel)\b|\bin korean\b/i;
/** 숫자만 보여 주는 영상(MLB 영어 제목) */
const STATS_ONLY = /^measuring the stats\b/i;

/**
 * 한 선수 한 경기의 영상 가운데 이어 볼 장면. 받은 순서를 지킨다. 모두 빠지면 첫 영상 하나는 남긴다.
 * 같은 주소가 또 오면 하나만 남긴다. 플레이어는 주소가 바뀔 때 다시 틀어서, 같은 영상이 잇달아 오면 거기서 멈춘다
 */
export function reelScenes<T extends Pick<VideoItem, "highlight">>(videos: readonly T[]): T[] {
  const urls = new Set<string | null>();
  const scenes = videos.filter(({ highlight: h }) => {
    const url = h.hlsUrl ?? h.mp4Url;
    if (urls.has(url) || !isScene(h) || STATS_ONLY.test(h.title ?? "")) return false;
    urls.add(url);
    return true;
  });
  return scenes.length > 0 ? scenes : videos.slice(0, 1);
}

/** 그 장면을 처음 보여 주는 짧은 영상인가(다시 보여 주는 영상, 모음·인터뷰가 아니다) */
function isScene(h: VideoItem["highlight"]): boolean {
  return (h.durationSec ?? 0) <= SCENE_MAX_SEC && !REPEATED.test(h.title ?? "");
}

/**
 * 영상 메뉴 목록: 같은 홈런을 다시 보여 주는 '필드 뷰'·'한국어 중계'를 뺀다(사용자 2027-01-03). 그 선수 그 경기에 원래 장면이 있을 때만
 * 빼서, 경기의 영상이 모두 사라지지는 않는다. 서버는 경기마다 대표 하나를 앞쪽에 두는데 대표가 빠지는 영상이면 그 자리에 원래 장면을
 * 둔다. 그냥 빼면 그 경기 홈런이 목록 맨 뒤로 밀린다
 */
export function withoutRepeats<T extends Pick<VideoItem, "game" | "highlight">>(videos: readonly T[]): T[] {
  const gameOf = (v: T) => `${v.game.playerId} ${v.game.gameId}`;
  const scene = new Map<string, T>();
  for (const v of videos) if (isScene(v.highlight) && !scene.has(gameOf(v))) scene.set(gameOf(v), v);
  const kept = videos.flatMap((v) => {
    const original = scene.get(gameOf(v));
    return original && REPEATED.test(v.highlight.title ?? "") ? [original] : [v];
  });
  return [...new Set(kept)]; // 원래 장면은 앞으로 옮긴 자리에 한 번만 둔다
}

/** 그 경기의 전체 하이라이트. 서버가 아직 안 받았거나 MLB에 없으면 null */
export function recapOf(recaps: readonly GameRecap[], gameId: number): GameHighlight | null {
  return recaps.find((r) => r.gameId === gameId)?.highlight ?? null;
}
