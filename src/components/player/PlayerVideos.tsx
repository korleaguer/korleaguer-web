import Link from "next/link";
import type { GameRecap, VideoItem } from "@/lib/api";
import { formatClock, formatSeasonDay, formatSummary, kstDayKey } from "@/lib/format";
import { recapOf, reelScenes } from "@/lib/gameReel";
import Section from "@/components/Section";

/** 보이는 경기 수 */
const SHOWN = 4;

/**
 * 선수 페이지 '최근 경기 하이라이트'(사용자 2027-01-02 시안 3안, 이슈 #693. 12-13에는 장면 하나짜리 '최근 경기 영상'이었다).
 * 영상 메뉴(GET /api/videos)에서 이 선수 영상이 있는 경기를 이번 시즌부터 네 개. 이번 시즌 경기가 모자라면(개막 직후) 지난 시즌으로
 * 채우고 날짜에 연도를 붙인다(이슈 #642). 누르면 그 경기의 우리 선수 장면들 다음에 경기 하이라이트까지 이어서 튼다(/videos?player=&game=).
 * 카드의 길이와 아래 줄은 그렇게 이어 보는 전체다(lib/gameReel).
 * 휴대폰은 옆으로 밀고(카드 폭 10rem), 640px 이상은 네 칸에 나란히. 영상이 없는 선수(투수 대부분·마이너)는 칸이 없다
 */
export default function PlayerVideos({
  playerId,
  season,
  videos,
  recaps,
}: {
  playerId: number;
  season: number;
  videos: VideoItem[];
  recaps: GameRecap[];
}) {
  const games = new Map<number, VideoItem[]>();
  // 최근 시즌부터. 같은 시즌 안에서는 서버가 준 순서다
  for (const v of videos.toSorted((a, b) => year(b) - year(a))) {
    if (v.game.playerId !== playerId) continue;
    games.set(v.game.gameId, [...(games.get(v.game.gameId) ?? []), v]);
  }
  const picked = [...games.values()].slice(0, SHOWN);
  if (picked.length === 0) return null;
  return (
    <Section
      id="videos-title"
      title="최근 경기 하이라이트"
      aside={
        <Link
          href={`/videos?player=${playerId}`}
          className="press tap-target inline-flex items-center gap-0.5 whitespace-nowrap text-label text-accent-ink hover:underline"
        >
          영상 모두
          <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </Link>
      }
    >
      {/* relative: 카드 안 화면 낭독기용 숨은 글자('길이 0:15', sr-only = absolute)가 이 가로 스크롤 상자를 기준으로 자리를 잡게 한다.
          없으면 숨은 글자가 상자 밖(문서) 기준으로 자리를 잡아 상자가 잘라 주지 못하고, 휴대폰 문서 폭이 528px로 늘어
          화면이 옆으로 밀리고 화면 폭에 붙는 창·알림까지 넓어졌다(이슈 #589) */}
      <ul className="no-scrollbar relative -mx-3 flex gap-3 overflow-x-auto overscroll-x-contain px-3 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
        {picked.map((found) => (
          <li key={found[0].game.gameId} className="w-40 shrink-0 sm:w-auto">
            <GameCard scenes={reelScenes(found)} recapSec={recapOf(recaps, found[0].game.gameId)?.durationSec ?? 0} season={season} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** 경기한 해(한국 시각) */
function year(video: VideoItem): number {
  return Number(video.game.startTimeKst.slice(0, 4));
}

/** 카드 글자: 그 경기 기록 한 줄('4타수 1안타 1홈런 1타점'). 도루와 괄호 안 설명은 빼 한 줄에 담는다. 기록이 없으면 장면 제목 */
function gameLine({ game, highlight }: VideoItem): string {
  const line = formatSummary(game.summary).replace(/\s*\([^)]*\)/g, "").replace(/\s*\d+도루/g, "").trim();
  return line || highlight.titleKo || highlight.title || "경기 영상";
}

/** scenes는 이어 볼 우리 선수 장면(하나 이상), recapSec은 이어지는 경기 하이라이트 길이(없으면 0) */
function GameCard({ scenes, recapSec, season }: { scenes: VideoItem[]; recapSec: number; season: number }) {
  const { game, highlight } = scenes[0];
  const day = kstDayKey(game.startTimeKst);
  const sceneSec = scenes.reduce((sum, v) => sum + (v.highlight.durationSec ?? 0), 0);
  const total = sceneSec + recapSec;
  const duration = total > 0 ? formatClock(total) : null;
  return (
    // relative: 카드 안 화면 낭독기용 숨은 글자(sr-only, absolute)가 카드를 기준으로 자리를 잡게 한다.
    // 바깥 줄의 relative만 믿으면 카드를 다른 가로 스크롤 줄로 옮겼을 때 넘침이 다시 생긴다(PR #603 리뷰)
    <Link href={`/videos?player=${game.playerId}&game=${game.gameId}`} className="press-soft relative block">
      <span className="relative block aspect-video overflow-hidden rounded-xl bg-black">
        {highlight.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- MLB 영상 정지 화면(영상 메뉴와 같은 주소)
          <img src={highlight.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
        )}
        <span aria-hidden className="absolute bottom-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white">
          <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
            <path d="M5 3.5v9l7.5-4.5z" />
          </svg>
        </span>
        {duration && (
          <span aria-hidden className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1 text-caption text-white tabular-nums">
            {duration}
          </span>
        )}
      </span>
      {/* 이어 볼 길이의 비율: 파랑 = 우리 선수 장면, 회색 = 경기 하이라이트(영상 화면 위쪽 구간 줄과 같은 순서) */}
      {recapSec > 0 && (
        <span aria-hidden className="mt-1.5 flex h-1 gap-0.5">
          <span style={{ flexGrow: Math.max(1, sceneSec) }} className="basis-0 rounded-full bg-accent" />
          <span style={{ flexGrow: recapSec }} className="basis-0 rounded-full bg-muted/35" />
        </span>
      )}
      <span className="mt-1.5 line-clamp-2 block text-label">{gameLine(scenes[0])}</span>
      <span className="block text-caption text-muted">
        {day ? formatSeasonDay(day, season) : ""}
        {game.opponentKo && ` · ${game.opponentKo}전`}
      </span>
      {/* 낭독기는 제목·날짜를 먼저 읽고 길이를 맨 뒤에 듣는다(정지 화면 위 길이는 보이기만) */}
      {duration && <span className="sr-only">{`, 길이 ${duration}`}</span>}
    </Link>
  );
}
