import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getHome, getPlayers } from "@/lib/api";
import { readMyPlayers } from "@/lib/myPlayers";
import { orderPlayers } from "@/lib/playerOrder";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import StateNotice from "@/components/StateNotice";
import { shareMeta, SITE_NAME } from "@/lib/share";

// <title>: "선수 · KOR Leaguer" (뒷부분은 layout의 template이 붙인다). 선수가 있으면 선수 페이지로 보내서 선수가 없을 때·오류일 때만 쓴다
const TITLE = "선수";
const DESCRIPTION = "해외파 한국 선수의 폼·기사·영상을 선수마다 한 화면에.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...shareMeta(`${TITLE} · ${SITE_NAME}`, DESCRIPTION, "/players"),
};

// 뼈대를 먼저 보내지 않고 응답을 다 정한 뒤 보낸다(Cache Components의 '막는 화면'). 보낼 곳만 정하는 화면이라 그려 둘 뼈대가 없고,
// 그래야 브라우저가 처음 열 때도 HTTP 리디렉트로 바로 간다(뼈대를 흘려보낸 뒤면 화면 안 스크립트로 옮겨 간다)
export const instant = false;

/**
 * 선수 탭(사용자 12-13 C안 '선수 페이지 바로'). 목록을 그리지 않고 첫 선수의 선수 페이지로 보낸다: 이 기기의 내 선수 1번, 없으면 홈
 * 성적표와 같은 순서의 첫 선수(lib/playerOrder). 다른 선수는 선수 페이지 맨 위 선수 알약 줄로 넘긴다.
 * 예전 1년 연표 목록은 홈 성적표와 같은 6명 목록이 두 번이었고, 선수 페이지까지 두 번 눌러야 했다
 */
export default async function PlayersPage() {
  const [playersResult, myIds] = await Promise.all([getPlayers(), readMyPlayers()]);
  if (playersResult.ok && playersResult.data.length > 0) {
    const players = playersResult.data;
    const mine = myIds.find((id) => players.some((p) => p.id === id));
    // 내 선수가 있으면 홈 응답을 기다리지 않는다. 홈 응답을 못 받으면 선수 목록(api) 순서의 첫 선수
    const first = mine ?? orderPlayers(players, myIds, await getHome().then((r) => (r.ok ? r.data : null)))[0].id;
    redirect(`/players/${first}`);
  }
  return (
    <div className="space-y-4">
      <h1 className="px-1 text-display">선수</h1>
      {playersResult.ok ? (
        <StateNotice emoji="⚾" title="아직 등록된 선수가 없어요" detail="선수가 등록되면 여기서 선수 페이지가 바로 열려요." />
      ) : (
        <ApiErrorNotice failure={playersResult.failure} />
      )}
    </div>
  );
}
