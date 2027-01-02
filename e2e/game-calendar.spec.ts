import { expect, test } from "@playwright/test";
import { buildGameCalendar } from "@/lib/gameLog";
import type { GameLine } from "@/lib/api";

// 선수 경기 달력이 처음 여는 달(사용자 2027-01-03): 마지막으로 타석에 선(투수는 던진) 달
function game(day: string, played: boolean, plateAppearances: number | null = null): GameLine {
  return {
    playerId: 1,
    nameKo: "선수",
    photoUrl: null,
    gameId: Number(day.replaceAll("-", "")),
    startTimeKst: `${day}T10:00:00+09:00`,
    gameStatus: "final",
    played,
    summary: "",
    batting: plateAppearances === null ? null : { plateAppearances, atBats: plateAppearances, hits: 0, homeRuns: 0 },
    pitching: null,
  } as unknown as GameLine;
}
const opens = (games: GameLine[], role: "HITTER" | "PITCHER" = "HITTER") => buildGameCalendar(games, [], role).defaultMonth;

test("결장과 타석 없는 출전뿐인 달은 건너뛰고 마지막으로 타석에 선 달을 연다", () => {
  expect(opens([game("2026-10-16", false), game("2026-10-08", true, 0), game("2026-09-21", true, 4)])).toBe("2026-09");
  expect(opens([game("2026-10-16", false), game("2026-10-08", true, 1), game("2026-09-21", true, 4)])).toBe("2026-10");
});

test("투수는 마지막으로 던진 달을 연다", () => {
  expect(opens([game("2026-10-16", false), game("2026-09-21", true)], "PITCHER")).toBe("2026-09");
});

test("타석에 선 경기가 하나도 없으면 마지막 경기가 있는 달을 연다", () => {
  expect(opens([game("2026-10-16", false), game("2026-09-21", false)])).toBe("2026-10");
});
