import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { getVideos, type VideoItem, type VideosResponse } from "@/lib/api";
import { formatDate, formatSummary } from "@/lib/format";
import { recapOf, reelScenes, withoutRepeats } from "@/lib/gameReel";
import { canonicalMeta, shareMeta, SITE_NAME } from "@/lib/share";
import { videoShareId } from "@/lib/videoHosts";
import { parseVideosSeen, VIDEOS_SEEN_COOKIE } from "@/lib/videosSeen";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import PageSuspense from "@/components/PageSuspense";
import StateNotice, { stateActionClass } from "@/components/StateNotice";
import FeedFrame from "@/components/videos/FeedFrame";
import VideoFeed from "@/components/videos/VideoFeed";
import type { SlideVideo } from "@/components/videos/VideoSlide";

// <title>: "영상 · KOR Leaguer" (뒷부분은 layout의 template이 붙인다)
const TITLE = "영상";
const DESCRIPTION = "해외파 한국 선수 MLB 하이라이트를 세로 화면으로 넘겨 봐요.";

/**
 * 공유 미리보기. ?v=영상 번호(공유 단추가 만든 주소, 이슈 #626)면 그 영상의 사진·선수·장면 제목을 카드로 붙인다.
 * 그 영상이 목록에 없으면(영상이 내려감, 잘못된 번호) 영상 메뉴 카드다
 */
export async function generateMetadata({ searchParams }: PageProps<"/videos">): Promise<Metadata> {
  const { v, player, game: gamePk } = await searchParams;
  const result = typeof v === "string" ? await getVideos() : null;
  const data = result?.ok ? result.data : null;
  const video = data?.videos.find((item) => videoShareId(item.highlight) === v);
  if (!data || !video) {
    return {
      title: TITLE,
      description: DESCRIPTION,
      ...canonicalMeta("/videos", v, player, gamePk),
      ...shareMeta(`${TITLE} · ${SITE_NAME}`, DESCRIPTION, "/videos"),
    };
  }
  const { game, highlight } = toSlideVideo(video, data.season);
  const scene = highlight.titleKo || highlight.title || "하이라이트";
  const title = scene.includes(game.nameKo) ? scene : `${game.nameKo} · ${scene}`;
  const description = [game.date, game.opponentKo ? `vs ${game.opponentKo}` : null, formatSummary(game.summary)]
    .filter(Boolean)
    .join(" · ");
  // 사진은 MLB 대표 사진(960×540 JPG) 그대로다. 그림을 새로 만들지 않는다
  const image = highlight.imageUrl
    ? { url: highlight.imageUrl, alt: title, width: 960, height: 540, type: "image/jpeg" }
    : undefined;
  return { title, description, ...shareMeta(title, description, `/videos?v=${v}`, image) };
}

/**
 * 영상 메뉴(이슈 #479, 사용자 12-08 메뉴 4칸 'A'). 지금 선수들이 나온 메이저 경기의 하이라이트를 한 장씩 넘긴다.
 * 이번 시즌만이 아니라 2019년 뒤 지난 시즌도 있고, 이 기기에서 안 본 영상이 먼저 나온다(이슈 #642, UX-DIRECTION.md §4).
 * 영상은 MLB 서버에서 브라우저가 바로 받는다(우리 서버를 거치지 않고 저장하지도 않는다).
 * 주소로 처음 모습을 고를 수 있다(이슈 #563): ?player=선수 번호면 그 선수로 거른 채로 열고, &game=경기 번호를 더하면 그 경기 영상부터 보인다.
 * 그 경기는 우리 선수 장면들 다음에 경기 하이라이트까지 저절로 이어진다(이슈 #693). 선수 페이지 경기 카드와 홈 '최근 폼' 창의 '마지막 경기 영상'이 이 주소로 온다. ?v=영상 번호(공유 주소, 이슈 #626)면 거르지 않은 전체에서 그 영상부터 보인다
 */
export default function VideosPage({ searchParams }: PageProps<"/videos">) {
  return (
    <PageSuspense fallback={<FeedSkeleton />}>
      <VideosContent searchParams={searchParams} />
    </PageSuspense>
  );
}

/** 주소 값 하나를 양의 정수로. 없거나 숫자가 아니면 null */
function positiveInt(value: string | string[] | undefined): number | null {
  const n = typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

async function VideosContent({ searchParams }: Pick<PageProps<"/videos">, "searchParams">) {
  const [result, query, cookieStore] = await Promise.all([getVideos(), searchParams, cookies()]);
  if (!result.ok) return <ApiErrorNotice level={1} failure={result.failure} />;
  if (result.data.videos.length === 0) {
    return (
      <StateNotice
        level={1}
        emoji="🎬"
        title="아직 올라온 영상이 없어요"
        detail="우리 선수가 나온 경기의 하이라이트가 올라오면 여기에 모여요."
        action={
          <Link href="/" className={stateActionClass}>
            홈으로
          </Link>
        }
      />
    );
  }
  // 떠오르는 움직임(PageSuspense .content-in)을 걸지 않는다. 어두운 영상 화면이 투명에서 시작하면 어두운 뼈대가 빠진 자리에
  // 밝은 페이지 바탕이 잠깐 비친다. display: contents 상자는 그려지지 않아 움직임이 걸리지 않는다
  // 목록에 없는 선수(명단에서 빠진 선수, 잘못된 번호)면 거르지 않고 전체를 보인다. 경기는 그 선수 영상 안에서 찾는다(VideoFeed)
  // 공유 주소(?v=)가 목록에 있으면 그 영상이 먼저다. 없으면(내려간 영상 등) 처음부터
  const shared = typeof query.v === "string" && result.data.videos.some((v) => videoShareId(v.highlight) === query.v) ? query.v : null;
  const player = shared == null ? positiveInt(query.player) : null;
  const initialPlayer = player != null && result.data.videos.some((v) => v.game.playerId === player) ? player : null;
  const initialGame = initialPlayer != null ? positiveInt(query.game) : null;
  // 메뉴에서 뺀 영상(필드 뷰·한국어 중계)도 전에 공유한 주소로 오면 그 영상부터 보인다
  const menu = withoutRepeats(result.data.videos);
  const sharedVideo = shared == null ? undefined : result.data.videos.find((v) => videoShareId(v.highlight) === shared);
  const videos = sharedVideo && !menu.includes(sharedVideo) ? [sharedVideo, ...menu] : menu;
  return (
    <div className="contents">
      <VideoFeed
        videos={videos.map((v) => toSlideVideo(v, result.data.season))}
        seen={parseVideosSeen(cookieStore.get(VIDEOS_SEEN_COOKIE)?.value)}
        initialPlayer={initialPlayer}
        initialGame={initialGame}
        reel={initialGame != null ? gameReel(result.data, initialPlayer, initialGame) : null}
        initialVideo={shared}
      />
    </div>
  );
}

/**
 * 경기 주소(?player=&game=)로 열면 맨 앞 한 장에서 이어 트는 영상들: 그 선수 장면들 → 경기 하이라이트(lib/gameReel, 이슈 #693).
 * 장면 하나뿐이고 경기 하이라이트도 없으면 그 하나만 준다(VideoFeed가 되풀이한다). 그 경기 영상이 없으면 null
 */
function gameReel(data: VideosResponse, player: number | null, game: number): SlideVideo[] | null {
  const scenes = reelScenes(data.videos.filter((v) => v.game.playerId === player && v.game.gameId === game));
  const parts = scenes.map((v) => toSlideVideo(v, data.season));
  const recap = recapOf(data.recaps, game);
  // 장면이 모두 빠져 남긴 첫 영상이 그 하이라이트일 수 있다. 같은 영상을 두 번 잇지 않는다
  if (recap && parts.length > 0 && !parts.some((p) => (p.highlight.hlsUrl ?? p.highlight.mp4Url) === (recap.hlsUrl ?? recap.mp4Url))) {
    parts.push({
      game: parts[0].game,
      highlight: { ...recap, title: "", titleKo: "경기 하이라이트", mp4Url: recap.hlsUrl ? null : recap.mp4Url },
      recap: true,
    });
  }
  return parts.length > 0 ? parts : null;
}

/**
 * 화면에 쓰는 칸만 브라우저로 넘긴다(이슈 #518). 넘긴 값은 영상 수만큼 페이지 HTML에 그대로 실려서,
 * 타격·투구 기록 같은 다른 칸까지 넘기면 그만큼 받고 읽는 데 오래 걸린다.
 * HLS 주소가 있으면 mp4 주소는 쓰지 않고, 한글 제목이 있으면 영어 제목은 쓰지 않아 비운다.
 */
function toSlideVideo({ game, highlight }: VideoItem, season: number): SlideVideo {
  // MLB 시즌은 한 해 안에 끝나 연도로 견준다(formatSeasonDay와 같다)
  const year = Number(game.startTimeKst.slice(0, 4));
  const pastYear = year === season ? null : year;
  const day = formatDate(game.startTimeKst);
  return {
    game: {
      playerId: game.playerId,
      gameId: game.gameId,
      nameKo: game.nameKo,
      photoUrl: game.photoUrl,
      teamAbbr: game.teamAbbr,
      photoTeamAbbr: game.photoTeamAbbr,
      opponentKo: game.opponentKo,
      summary: game.summary,
      teamScore: game.teamScore,
      opponentScore: game.opponentScore,
      result: game.result,
      date: pastYear == null ? day : `${pastYear}년 ${day}`,
      pastYear,
    },
    highlight: {
      ...highlight,
      title: highlight.titleKo ? "" : highlight.title,
      mp4Url: highlight.hlsUrl ? null : highlight.mp4Url,
    },
  };
}

/**
 * 불러오는 동안: 영상 화면과 같은 자리(휴대폰은 화면 전체, PC는 머리글 아래)에 영상 화면과 같은 모양을 흐리게 둔다.
 * 위 뒤로·선수 알약, 아래 선수·제목·기록과 소리·⤢ 단추 자리. 화면이 뜰 때 이것들이 갑자기 생기지 않는다(이슈 #541)
 */
function FeedSkeleton() {
  const bar = "rounded-full bg-white/10";
  return (
    <FeedFrame skeleton>
      <div className="relative h-full w-full max-w-[30rem] bg-black animate-pulse motion-reduce:animate-none">
        <div className="flex gap-2 px-3 py-2">
          <div className={`size-11 shrink-0 in-app:hidden lg:hidden ${bar}`} />
          <div className={`h-11 w-16 ${bar}`} />
          <div className={`h-11 w-20 ${bar}`} />
          <div className={`h-11 w-20 ${bar}`} />
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-2 pt-16 pr-2 pb-5 pl-4 in-ios-app:pb-[calc(var(--app-tab-bar)+0.75rem)] sm:pl-5">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-center gap-3">
              <div className={`size-11 ${bar}`} />
              <div className="space-y-2">
                <div className={`h-4 w-16 ${bar}`} />
                <div className={`h-3 w-32 ${bar}`} />
              </div>
            </div>
            <div className={`h-6 w-40 ${bar}`} />
            <div className={`h-4 w-52 ${bar}`} />
            <div className={`h-3 w-36 ${bar}`} />
          </div>
          <div className="flex shrink-0 flex-col gap-1 pb-1">
            <div className={`size-11 ${bar}`} />
            <div className={`size-11 ${bar}`} />
          </div>
        </div>
      </div>
      {/* PC 오른쪽 영상 목록 칸. 비워 두면 화면이 뜰 때 가운데 영상 칸이 옆으로 밀린다 */}
      <div className="hidden w-80 shrink-0 border-l border-white/10 lg:block" />
    </FeedFrame>
  );
}
