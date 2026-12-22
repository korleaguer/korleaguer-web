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
const seoulParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/**
 * 마이너 경기의 공식 날짜(현지 날짜). 응답에는 한국 시작 시각만 있다. 미국 경기는 한국 15시 이후 시작이면 미국 오전 경기라 한국 날짜와
 * 같은 날이고(동부 10시 35분 = 한국 23시 35분), 그 전이면 미국 저녁·낮 경기라 한국 날짜 하루 전이다(동부 19시 = 한국 다음 날 8시,
 * 태평양 11시 = 한국 다음 날 3시). 시작 시각을 아직 못 받은 경기는 서버가 공식 날짜 다음 날 8시로 어림해 전날로 맞는다(MinorRecords)
 */
function minorOfficialDay(startTimeKst: string): string {
  const parts = Object.fromEntries(seoulParts.formatToParts(new Date(startTimeKst)).map((p) => [p.type, p.value]));
  const day = new Date(`${parts.year}-${parts.month}-${parts.day}T12:00:00Z`);
  if (Number(parts.hour) < 15) day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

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
    // 마이너 점 날짜는 공식 경기 날짜(서버 g.getGameDate())라 한국 시작 시각에서 되짚는다
    ...minorGames
      .filter((g) => g.batting != null || g.pitching != null)
      .map((g) => ({
        gameId: g.gamePk,
        startTimeKst: g.startTimeKst,
        pointDay: minorOfficialDay(g.startTimeKst),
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
    // 서버가 점을 세우는 순서와 맞춘다(MyPlayersService.recentForm: 메이저 다음 마이너를 이어 붙이고 날짜로만 안정 정렬):
    // 날짜, 같은 날이면 메이저 먼저, 메이저끼리는 시작 시각, 마이너끼리는 경기 번호(sortedMinor. 마이너는 시작 시각을 못 받으면
    // 두 경기가 같은 어림 시각이라 시각으로는 가를 수 없다)
    .sort((a, b) => {
      const minorA = a.levelKo != null;
      const minorB = b.levelKo != null;
      if (a.pointDay !== b.pointDay) return a.pointDay.localeCompare(b.pointDay);
      if (minorA !== minorB) return minorA ? 1 : -1;
      return minorA ? a.gameId - b.gameId : a.startTimeKst.localeCompare(b.startTimeKst);
    })
    .slice(-KEEP);
  return Response.json(out, { headers: { "cache-control": "private, max-age=60" } });
}
