import Link from "next/link";
import type { VideoItem } from "@/lib/api";
import { formatSeasonDay, kstDayKey } from "@/lib/format";
import Section from "@/components/Section";

/** 보이는 영상 수 */
const SHOWN = 4;

/**
 * 선수 페이지 '최근 경기 영상'(사용자 12-13 시안 '추천대로', 이슈 #564). 영상 메뉴(GET /api/videos)에서 이 선수 영상을
 * 이번 시즌부터 경기마다 하나씩 네 개. 이번 시즌 영상이 모자라면(개막 직후) 지난 시즌으로 채우고 날짜에 연도를 붙인다(이슈 #642).
 * 경기마다 하나라서 누르면 영상 메뉴의 그 경기 첫 영상(/videos?player=&game=)부터 열린다.
 * 휴대폰은 옆으로 밀고(카드 폭 10rem), 640px 이상은 네 칸에 나란히. 영상이 없는 선수(투수 대부분·마이너)는 칸이 없다
 */
export default function PlayerVideos({ playerId, season, videos }: { playerId: number; season: number; videos: VideoItem[] }) {
  const games = new Set<number>();
  const picked: VideoItem[] = [];
  // 최근 시즌부터. 같은 시즌 안에서는 서버가 준 순서다
  for (const v of videos.toSorted((a, b) => year(b) - year(a))) {
    if (v.game.playerId !== playerId || games.has(v.game.gameId)) continue;
    games.add(v.game.gameId);
    picked.push(v);
    if (picked.length === SHOWN) break;
  }
  if (picked.length === 0) return null;
  return (
    <Section
      id="videos-title"
      title="최근 경기 영상"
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
        {picked.map((v) => (
          <li key={v.game.gameId} className="w-40 shrink-0 sm:w-auto">
            <VideoCard video={v} season={season} />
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

function VideoCard({ video: { game, highlight }, season }: { video: VideoItem; season: number }) {
  const day = kstDayKey(game.startTimeKst);
  const title = highlight.titleKo || highlight.title || "경기 영상";
  const duration = highlight.durationSec != null ? `${Math.floor(highlight.durationSec / 60)}:${String(highlight.durationSec % 60).padStart(2, "0")}` : null;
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
      <span className="mt-1.5 line-clamp-2 block text-label">{title}</span>
      <span className="block text-caption text-muted">
        {day ? formatSeasonDay(day, season) : ""}
        {game.opponentKo && ` · ${game.opponentKo}전`}
      </span>
      {/* 낭독기는 제목·날짜를 먼저 읽고 길이를 맨 뒤에 듣는다(정지 화면 위 길이는 보이기만) */}
      {duration && <span className="sr-only">{`, 길이 ${duration}`}</span>}
    </Link>
  );
}
