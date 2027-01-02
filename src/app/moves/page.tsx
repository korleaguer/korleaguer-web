import type { Metadata } from "next";
import { canonicalMeta, shareMeta, SITE_NAME } from "@/lib/share";
import { MovesSkeleton } from "@/components/PageSkeleton";
import PageSuspense from "@/components/PageSuspense";
import MovesView, { MOVES_TITLE } from "@/components/moves/MovesView";

// 설명은 공유 카드에 제목과 함께 나오므로 제목의 말을 되풀이하지 않는다
const DESCRIPTION = "우리 선수 트레이드설·계약 기사를 선수마다 모아 봐요.";

export const metadata: Metadata = {
  title: MOVES_TITLE,
  description: DESCRIPTION,
  ...canonicalMeta("/moves"),
  ...shareMeta(`${MOVES_TITLE} · ${SITE_NAME}`, DESCRIPTION),
};

/** 전체 이적 소식(홈 이적 소식 카드의 '전체 보기 ›', 이슈 #483). 홈 아래 페이지라 위 메뉴는 켜지지 않는다 */
export default function MovesPage() {
  return (
    <PageSuspense fallback={<MovesSkeleton />}>
      <MovesView playerId={null} groupKey={null} />
    </PageSuspense>
  );
}
