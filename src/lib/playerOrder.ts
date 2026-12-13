import type { HomeResponse, PlayerSummary } from "@/lib/api";

/**
 * 선수 탭의 선수 순서(사용자 12-13 C안 '선수 페이지 바로'): 이 기기의 내 선수(고른 순서) → 나머지는 홈 '시즌 성적표'와 같은 순서
 * (서버가 매긴 시즌 판정 순, 성적표가 없는 선수는 맨 끝). 성적표는 비시즌에만 있어서 없으면 선수 목록(api) 순서다.
 * 선수 탭(/players)은 이 순서의 첫 선수 페이지로 보내고, 선수 페이지 맨 위 선수 알약 줄도 이 순서다
 */
export function orderPlayers(players: readonly PlayerSummary[], myIds: readonly number[], home: HomeResponse | null): PlayerSummary[] {
  const report = new Map(home?.offseason?.report.map((r, i) => [r.playerId, i]));
  const mine = (p: PlayerSummary) => {
    const i = myIds.indexOf(p.id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const reportRank = (p: PlayerSummary) => report.get(p.id) ?? Number.MAX_SAFE_INTEGER;
  // sort는 같은 값끼리 원래(api) 순서를 지킨다
  return [...players].sort((a, b) => mine(a) - mine(b) || reportRank(a) - reportRank(b));
}
