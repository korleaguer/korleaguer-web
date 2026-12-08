import type { Metadata } from "next";
import { getHome } from "@/lib/api";
import { PLAYER_ID } from "@/lib/ids";
import NotFoundNotice from "@/components/NotFoundNotice";
import { MovesSkeleton } from "@/components/PageSkeleton";
import PageSuspense from "@/components/PageSuspense";
import MovesView from "@/components/moves/MovesView";

type Props = PageProps<"/moves/[playerId]">;

// <title>: "이정후 이적 소식 · KOR Leaguer". 소식은 30일이 지나면 빠지는 잠깐의 목록이라 검색에 넣지 않는다
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { playerId } = await params;
  const home = PLAYER_ID.test(playerId) ? await getHome() : null;
  const name = home?.ok ? home.data.moves?.stories.find((s) => s.playerId === Number(playerId))?.nameKo : undefined;
  return { title: name ? `${name} 이적 소식` : "이적 소식", robots: { index: false, follow: true } };
}

/** 선수 한 명의 이적 소식(홈 카드 줄·전체 이적 소식의 줄, 이슈 #483). ?g=종류.팀 이면 그 묶음을 맨 위에 둔다 */
export default function PlayerMovesPage({ params, searchParams }: Props) {
  return (
    <PageSuspense fallback={<MovesSkeleton player />}>
      <PlayerMoves params={params} searchParams={searchParams} />
    </PageSuspense>
  );
}

async function PlayerMoves({ params, searchParams }: Props) {
  const [{ playerId }, { g }] = await Promise.all([params, searchParams]);
  if (!PLAYER_ID.test(playerId)) return <NotFoundNotice message="찾는 선수가 없어요" />;
  return <MovesView playerId={Number(playerId)} groupKey={typeof g === "string" ? g : null} />;
}
