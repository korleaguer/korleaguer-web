// 홈 '최근 폼' 창이 열릴 때 받는 그 선수의 최근 경기들: GET /players/{선수}/form-games
// 폼 점(서버 RecentForm·PitchingForm)에는 날짜와 값만 있어, 창에서 그 점의 상대·점수·한 줄 기록을 보이려면 경기 목록이 따로 필요하다.
// 서버 /api/my에 더하면 홈 첫 화면 응답이 선수 수 × 20경기만큼 커져서, 창을 열 때만 선수 화면과 같은 GET /api/players/{id}를 받아
// 필요한 칸만 추려 준다(그 응답은 getPlayer가 30초 저장해 선수 화면과 같이 쓴다).
import { getPlayer } from "@/lib/api";
import { parseId } from "@/lib/ids";
import type { FormGame } from "@/lib/recentForm";
import { failed } from "../games/ids";

/** 폼 점은 최근 20경기라, 기록이 없는 경기가 섞여도 넉넉하게 */
const KEEP = 40;

const easternDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

export async function GET(_request: Request, { params }: RouteContext<"/players/[id]/form-games">) {
  const { id } = await params;
  const playerId = parseId(id);
  if (playerId == null) return failed(404);
  const result = await getPlayer(playerId);
  if (!result.ok) return failed(result.failure === "notFound" ? 404 : 502);
  const { games, minorGames } = result.data;
  const out: FormGame[] = [
    // 메이저 점 날짜는 서버가 경기 시작 시각의 미국 동부 날짜로 센다(MyPlayersService.recentForm)
    ...games
      .filter((g) => g.played && (g.batting != null || g.pitching != null))
      .map((g) => ({
        gameId: g.gameId,
        startTimeKst: g.startTimeKst,
        pointDay: easternDay.format(new Date(g.startTimeKst)),
        // 이름이 없으면 api 정리 단계가 빈 글자로 바꿔 두어 ??가 아니라 ||로 약어를 쓴다
        opponentKo: g.opponentKo || g.opponentAbbr,
        teamScore: g.teamScore,
        opponentScore: g.opponentScore,
        result: g.result,
        summary: g.summary,
        levelKo: null,
        postseason: g.seasonType === "POSTSEASON",
        batted: g.batting != null,
        pitched: g.pitching != null,
      })),
    // 마이너 점 날짜는 공식 경기 날짜인데 응답에는 한국 시작 시각만 있다. 미국 경기의 한국 날짜는 늘 공식 날짜 다음 날이다(matchFormGames)
    ...minorGames
      .filter((g) => g.batting != null || g.pitching != null)
      .map((g) => ({
        gameId: g.gamePk,
        startTimeKst: g.startTimeKst,
        pointDay: null,
        opponentKo: g.opponentKo,
        teamScore: g.teamScore,
        opponentScore: g.opponentScore,
        result: g.result,
        summary: g.summary,
        levelKo: g.levelKo,
        postseason: g.seasonType === "POSTSEASON",
        batted: g.batting != null,
        pitched: g.pitching != null,
      })),
  ]
    .sort((a, b) => a.startTimeKst.localeCompare(b.startTimeKst))
    .slice(-KEEP);
  return Response.json(out, { headers: { "cache-control": "private, max-age=60" } });
}
