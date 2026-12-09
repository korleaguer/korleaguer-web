import type { Metadata } from "next";
import Link from "next/link";
import { getVideos, type VideoItem } from "@/lib/api";
import { shareMeta, SITE_NAME } from "@/lib/share";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import PageSuspense from "@/components/PageSuspense";
import StateNotice, { stateActionClass } from "@/components/StateNotice";
import VideoFeed from "@/components/videos/VideoFeed";
import type { SlideVideo } from "@/components/videos/VideoSlide";

// <title>: "영상 · KOR Leaguer" (뒷부분은 layout의 template이 붙인다)
const TITLE = "영상";
const DESCRIPTION = "해외파 한국 선수 MLB 하이라이트를 세로 화면으로 넘겨 봐요.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...shareMeta(`${TITLE} · ${SITE_NAME}`, DESCRIPTION, "/videos"),
};

/**
 * 영상 메뉴(이슈 #479, 사용자 12-08 메뉴 4칸 'A'). 이번 시즌 한국인 선수가 나온 메이저 경기의 하이라이트를 최신 경기부터 한 장씩 넘긴다.
 * 영상은 MLB 서버에서 브라우저가 바로 받는다(우리 서버를 거치지 않고 저장하지도 않는다).
 */
export default function VideosPage() {
  return (
    <PageSuspense fallback={<FeedSkeleton />}>
      <VideosContent />
    </PageSuspense>
  );
}

async function VideosContent() {
  const result = await getVideos();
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
  return (
    <div className="contents">
      <VideoFeed videos={result.data.videos.map(toSlideVideo)} />
    </div>
  );
}

/**
 * 화면에 쓰는 칸만 브라우저로 넘긴다(이슈 #518). 넘긴 값은 영상 수만큼 페이지 HTML에 그대로 실려서,
 * 타격·투구 기록 같은 다른 칸까지 넘기면 그만큼 받고 읽는 데 오래 걸린다.
 * HLS 주소가 있으면 mp4 주소는 쓰지 않고, 한글 제목이 있으면 영어 제목은 쓰지 않아 비운다.
 */
function toSlideVideo({ game, highlight }: VideoItem): SlideVideo {
  return {
    game: {
      playerId: game.playerId,
      gameId: game.gameId,
      nameKo: game.nameKo,
      photoUrl: game.photoUrl,
      teamAbbr: game.teamAbbr,
      photoTeamAbbr: game.photoTeamAbbr,
      startTimeKst: game.startTimeKst,
      opponentKo: game.opponentKo,
      summary: game.summary,
      teamScore: game.teamScore,
      opponentScore: game.opponentScore,
      result: game.result,
    },
    highlight: {
      ...highlight,
      title: highlight.titleKo ? "" : highlight.title,
      mp4Url: highlight.hlsUrl ? null : highlight.mp4Url,
    },
  };
}

/** 불러오는 동안: 영상 화면과 같은 자리를 어둡게 채운다 */
function FeedSkeleton() {
  return (
    <div
      aria-hidden
      className="fixed inset-x-0 top-14 bottom-0 z-30 flex justify-center bg-neutral-950 in-ios-app:bottom-[var(--app-tab-bar)]"
    >
      <div className="grid h-full w-full max-w-[30rem] grid-rows-[minmax(0,1fr)_auto]">
        <div className="animate-pulse bg-neutral-900 motion-reduce:animate-none" />
        <div className="h-40 bg-neutral-900" />
      </div>
    </div>
  );
}
