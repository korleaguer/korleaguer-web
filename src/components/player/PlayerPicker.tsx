import { getHome, getNewCounts, getPlayers } from "@/lib/api";
import { readMyPlayers } from "@/lib/myPlayers";
import { orderPlayers } from "@/lib/playerOrder";
import PlayerPickerNav from "./PlayerPickerNav";

/**
 * 선수 페이지 맨 위 선수 알약 줄(사용자 12-13 C안 '선수 페이지 바로'). 선수 탭이 목록 없이 첫 선수 페이지를 열어서, 다른 선수는
 * 이 줄로 넘긴다. 순서는 내 선수 → 홈 성적표 순서(lib/playerOrder). 이 기기의 마지막 방문 뒤 새 기사가 있는 선수는 사진 위
 * 파란 점(홈 성적표 '새 기사 n건'과 같은 기준). 선수 목록을 못 받았거나 선수가 한 명뿐이면 줄을 두지 않는다
 */
export default async function PlayerPicker({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, playersResult, myIds, home] = await Promise.all([params, getPlayers(), readMyPlayers(), getHome()]);
  if (!playersResult.ok || playersResult.data.length < 2) return null;
  const players = orderPlayers(playersResult.data, myIds, home.ok ? home.data : null);
  const counts = await getNewCounts(players.map((p) => p.id));
  return (
    <PlayerPickerNav
      players={players.map((p) => ({
        id: p.id,
        nameKo: p.nameKo,
        photoUrl: p.photoUrl,
        teamAbbr: p.teamAbbr,
        photoTeamAbbr: p.photoTeamAbbr,
        mine: myIds.includes(p.id),
        fresh: (counts[p.id] ?? 0) > 0,
      }))}
      currentId={Number(id)}
    />
  );
}
