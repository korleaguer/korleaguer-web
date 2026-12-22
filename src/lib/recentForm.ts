import type { GameLine, MyPlayer } from "@/lib/api";
import { leagueWords, type LeagueWords } from "@/lib/leagueWords";
import { levelKo } from "@/lib/playerStatus";

/**
 * 시즌 중 홈 '최근 폼'(UX-DIRECTION §4 12-22 1안). 선은 타자 최근 20경기, 투수 최근 10등판. 서버 값(타자 form, 투수 pitchingForm)을 줄의 작은 선과 창의 큰 선·말로 바꾼다.
 * - 점: 그 경기(등판)까지 10경기(10등판)의 리그 평균 대비 값(100 = 평균). 타자 wRC+, 투수 ERA+. 마이너는 그 단계 평균
 * - 창의 말: 고른 점(처음엔 마지막 점)을 다른 화면과 같은 말로('트리플A 평균보다 58% 잘 침', leagueWords)
 * - 표본이 적으면(타자 최근 10경기 25타석 아래, 투수 최근 10등판 24아웃 아래) 선은 옅게, 창의 마지막 점 말은 '타석이 적음'·'이닝이 적음'
 */
export interface RecentFormView {
  /** 리그 평균 대비 값(0~300으로 가둔 것), 오래된 것부터 */
  values: number[];
  /** 점마다 날짜(서버 기준: 메이저는 미국 동부 날짜, 마이너는 공식 경기 날짜) */
  dates: string[];
  pitcher: boolean;
  /** 최근 10경기 표본이 적다: 선은 옅게, 마지막 점 말 대신 fewText */
  few: boolean;
  /** 마이너면 단계 이름('트리플A'). 말 앞에 어느 평균인지 붙인다 */
  scope: string | undefined;
  /** '타석이 적음'·'이닝이 적음' */
  fewText: string;
  /** 화면 낭독기에 읽을 한 줄(줄 버튼의 설명) */
  spoken: string;
}

/**
 * 선에 그리는 점 수. 타자는 서버가 주는 20경기 그대로, 투수는 마지막 10등판만(12-22 기획: 고우석 20등판은 76일이라 '최근'이 아니고,
 * 10등판은 39일로 타자 20경기 23~47일과 맞다). 점 하나의 값(그날까지 10등판 ERA+)은 서버 그대로다
 */
export const HITTER_POINTS = 20;
export const PITCHER_POINTS = 10;

/** 타자: 최근 10경기 타석이 이만큼 안 되면 표본 적음 */
const MIN_PA = 25;
/** 투수: 최근 10등판 아웃이 이만큼(8이닝) 안 되면 표본 적음 */
const MIN_OUTS = 24;

/** 줄·창에 그릴 최근 폼. 서버 값이 없거나(10경기 안 됨) 점이 없으면 null */
export function recentForm(entry: MyPlayer): RecentFormView | null {
  // 마이너 선수의 점은 그 단계 평균과 비교한 값이라 어느 평균인지 앞에 붙인다(leagueWords와 같이 메이저는 붙이지 않음)
  const scope = entry.status?.kind === "MINORS" ? levelKo(entry.status.level) : undefined;
  const hit = entry.form;
  if (hit && hit.points.length > 0) {
    return view(
      hit.points.map((p) => p.wrcPlus),
      hit.points.map((p) => p.date),
      false,
      hit.plateAppearances < MIN_PA,
      scope,
    );
  }
  const pitch = entry.pitchingForm;
  if (pitch && pitch.points.length > 0) {
    const points = pitch.points.slice(-PITCHER_POINTS);
    return view(
      points.map((p) => p.eraPlus),
      points.map((p) => p.date),
      true,
      pitch.outs < MIN_OUTS,
      scope,
    );
  }
  return null;
}

function view(raw: number[], dates: string[], pitcher: boolean, few: boolean, scope: string | undefined): RecentFormView {
  // leagueWords와 같은 0~300으로 가둔다. 무실점 등판의 ERA+ 수천 같은 값 하나에 나머지 점이 눌리지 않게
  const values = raw.map((v) => Math.max(0, Math.min(300, v)));
  const fewText = pitcher ? "이닝이 적음" : "타석이 적음";
  const span = pitcher ? `최근 ${PITCHER_POINTS}등판` : `최근 ${HITTER_POINTS}경기`;
  const last = few ? fewText : leagueWords(values[values.length - 1], pitcher, scope).text;
  return { values, dates, pitcher, few, scope, fewText, spoken: `${span} 흐름, 최근 10${pitcher ? "등판" : "경기"} ${last}` };
}

/** 창의 큰 말: i번째 점. 마지막 점이 표본 적음이면 null(fewText를 쓴다) */
export function pointWords(view: RecentFormView, i: number): LeagueWords | null {
  if (view.few && i === view.values.length - 1) return null;
  return leagueWords(view.values[i], view.pitcher, view.scope);
}

/**
 * 선의 세로 범위: 선수마다 자기 범위(사용자 12-22 "물결이 잔잔해 도파민이 안 나온다"). 평균 100은 늘 안에 두고,
 * 폭이 80보다 좁으면 가운데를 두고 80으로 넓혀 작은 움직임은 부풀리지 않는다. 위아래 8% 여백
 */
export function formRange(values: readonly number[]): { lo: number; hi: number } {
  let lo = Math.min(...values, 100);
  let hi = Math.max(...values, 100);
  if (hi - lo < 80) {
    const mid = (hi + lo) / 2;
    lo = mid - 40;
    hi = mid + 40;
  }
  const pad = (hi - lo) * 0.08;
  return { lo: lo - pad, hi: hi + pad };
}

/** 창이 열릴 때 받는 경기 한 개(GET /players/{id}/form-games). 오래된 것부터 온다 */
export interface FormGame {
  gameId: number;
  startTimeKst: string;
  /** 메이저: 폼 점과 같은 미국 동부 날짜. 마이너: 모름(null, 한국 시작 날짜로 어림한다) */
  pointDay: string | null;
  opponentKo: string | null;
  teamScore: number | null;
  opponentScore: number | null;
  result: GameLine["result"];
  summary: string;
  /** 마이너 단계('트리플A'). 메이저면 null */
  levelKo: string | null;
  postseason: boolean;
  batted: boolean;
  pitched: boolean;
}

/**
 * 한국 날짜 열쇠의 하루 전. 마이너 경기의 한국 시작 날짜는 공식 날짜의 다음 날이다(미국 경기는 가장 이른 낮 경기도 한국 새벽이다.
 * 시각을 모르는 경기도 서버가 공식 날짜 다음 날로 어림한다, MinorRecords.startTimeKst)
 */
function prevDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function sameDay(game: FormGame, pointDay: string, kstDay: (iso: string) => string | null): boolean {
  if (game.pointDay) return game.pointDay === pointDay;
  // 같은 한국 날짜까지 맞다고 보면 그날 경기가 목록에서 빠졌을 때 전날 경기가 그 점에 붙는다(리뷰 지적)
  const kst = kstDay(game.startTimeKst);
  return kst != null && prevDay(kst) === pointDay;
}

/** 경기를 점 날짜 기준으로 본 날(메이저는 미국 동부 날짜, 마이너는 한국 날짜 하루 전) */
function dayOfPoint(game: FormGame, kstDay: (iso: string) => string | null): string {
  if (game.pointDay) return game.pointDay;
  const kst = kstDay(game.startTimeKst);
  return kst ? prevDay(kst) : "";
}

/**
 * 점마다 그 경기를 찾는다(못 찾으면 null). 점은 기록이 있는 경기를 날짜순으로 센 것이라, 뒤에서부터 같은 날짜 경기를 하나씩 짝짓는다.
 * 같은 날 두 경기(더블헤더)는 같은 날짜 점이 둘이라 뒤에서부터 차례로 맞는다. 날짜가 어긋나는 점은 비워 둔다(틀린 경기를 보이지 않게)
 */
export function matchFormGames(
  view: RecentFormView,
  games: readonly FormGame[],
  kstDay: (iso: string) => string | null,
): (FormGame | null)[] {
  const mine = games.filter((g) => (view.pitcher ? g.pitched : g.batted));
  const out: (FormGame | null)[] = view.dates.map(() => null);
  let j = mine.length - 1;
  for (let i = view.dates.length - 1; i >= 0 && j >= 0; i--) {
    // 점 날짜보다 뒤 경기(오늘 아직 점에 안 들어간 경기 등)는 건너뛴다
    let k = j;
    while (k >= 0 && !sameDay(mine[k], view.dates[i], kstDay) && dayOfPoint(mine[k], kstDay) > view.dates[i]) k--;
    if (k >= 0 && sameDay(mine[k], view.dates[i], kstDay)) {
      out[i] = mine[k];
      j = k - 1;
    }
  }
  return out;
}
