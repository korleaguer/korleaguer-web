// '내 선수' 카드의 최근 폼 요약 문구(이슈 #13). 숫자·종류는 서버가 주고, 화면 문장은 여기서 만든다.
import type { CardBasis, LevelTotals, MyPlayer, PlayCode, PlayLine } from "@/lib/api";
import { formatDateRange, formatEra, formatRate, formatSeasonDay } from "@/lib/format";
import { levelKo } from "@/lib/playerStatus";

/** 이름 아래 팀 줄: FA면 '전 마지막 팀'(선수 페이지 알약·선수 정보와 같은 말), 국내 리그로 돌아갔으면 그 팀 */
export function metaLine(entry: MyPlayer): string {
  const status = entry.status;
  const team = status?.kind === "KBO" && status.teamName ? status.teamName : entry.player.teamKo;
  const parts = [status?.kind === "FA" && team ? `전 ${team}` : team, entry.player.positionKo];
  return parts.filter(Boolean).join(" · ");
}

/**
 * 상태 줄(출전 줄 자리에 한 줄): 마이너면 소속 팀, 메이저 부상자 명단에서 재활 중이면 재활 팀, FA면 마지막 경기,
 * 국내 리그로 돌아갔으면 미국에서 뛴 마지막 경기.
 * 메이저 출전 줄(playText)이 있으면 쓰지 않는다.
 */
export function statusLine(entry: MyPlayer, season: number): string | null {
  const status = entry.status;
  if (!status) return null;
  if ((status.kind === "MINORS" || status.kind === "MINORS_IL") && status.teamName) {
    return entry.basis === "NONE" ? `${status.teamName} 합류, 아직 경기 없음` : `${status.teamName} 소속`;
  }
  if (status.kind === "IL" && entry.basis === "REHAB" && status.teamName) {
    return `${status.teamName}${status.level ? `(${levelKo(status.level)})` : ""}에서 재활 경기`;
  }
  // 새 시즌에 경기가 없으면 마지막 경기는 지난 시즌 경기라 연도를 붙인다(이슈 #635). FA·국내 복귀 카드는 늘 이번 시즌 합계가 있다
  const day = (date: string) => formatSeasonDay(date, season);
  if (status.kind === "FA" && status.lastGameDate) {
    return `마지막 경기 ${day(status.lastGameDate)} ${levelKo(status.lastGameLevel)}`;
  }
  if (status.kind === "KBO" && status.lastGameDate) {
    return `미국 마지막 경기 ${day(status.lastGameDate)} ${levelKo(status.lastGameLevel)}`;
  }
  return null;
}

/** 타자 출전 줄 글자: { label: "팀 최근 10경기", counts: "선발 9 · 교체 1 · 결장 0" } */
export function playText(play: PlayLine): { label: string; counts: string } | null {
  const recent = play.recent;
  if (!recent || recent.length === 0) return null;
  const count = (code: PlayCode) => recent.filter((c) => c === code).length;
  const after = play.after === "RETURNED" ? "복귀 후 " : play.after === "CALLED_UP" ? "콜업 후 " : "";
  const label = after ? `${after}팀 ${recent.length}경기` : `팀 최근 ${recent.length}경기`;
  const starter = count("STARTER");
  const sub = count("SUB");
  const played = count("PLAYED");
  // 선발·교체를 모르는 출전(시즌 초 등)이 있으면 따로 세고, 0인 선발·교체는 빼서 좁은 카드에서 한 줄에 둔다
  const parts: string[] = [];
  if (starter > 0 || played === 0) parts.push(`선발 ${starter}`);
  if (sub > 0 || played === 0) parts.push(`교체 ${sub}`);
  if (played > 0) parts.push(`출전 ${played}`);
  parts.push(`결장 ${count("ABSENT")}`);
  return { label, counts: parts.join(" · ") };
}

/** 투수 출전 줄: "최근 14일 3번 등판 · 마지막 등판 2일 전" */
export function pitcherPlayText(play: PlayLine): string | null {
  if (play.appearances14 == null) return null;
  const last = play.daysSinceLast;
  const tail = last == null ? "" : ` · 마지막 등판 ${last === 0 ? "오늘" : `${last}일 전`}`;
  return `최근 14일 ${play.appearances14}번 등판${tail}`;
}

/**
 * 큰 숫자 이름표 앞부분: "최근 7일", "트리플A 최근 7일", "다치기 전 7일", "마지막 7일", "재활 최근 7일".
 * 재활은 단계를 상태 줄에 적어 이름표를 짧게 둔다(좁은 카드에서 작은 숫자 칸을 밀어내지 않게).
 * fallback: 재활 경기가 최근 기간에 없어 마지막 재활 경기까지로 당겼는지
 */
export function periodLabel(basis: CardBasis, level: string | null, days: number, fallback = false): string {
  if (basis === "REHAB") return `재활 ${fallback ? "마지막" : "최근"} ${days}일`;
  const prefix = level && level !== "MLB" ? `${levelKo(level)} ` : "";
  const word = basis === "BEFORE_INJURY" ? "다치기 전" : basis === "LAST_PLAYED" ? "마지막" : "최근";
  return `${prefix}${word} ${days}일`;
}

/**
 * 기간을 당긴 카드(마지막·다치기 전)의 기간 설명: "다치기 전 7일 · 9월 15일(화) ~ 21일(월)".
 * 지난 시즌으로 당겼으면 연도를 붙인다(개막 직후 "2026년 10월 2일(금) ~ 8일(목)", 이슈 #635)
 */
export function periodNote(entry: MyPlayer, days: number, season: number): string | null {
  const year = Number(entry.toKst.slice(0, 4));
  const range = `${year === season ? "" : `${year}년\u00a0`}${formatDateRange(entry.fromKst, entry.toKst)}`;
  if (entry.basis === "LAST_PLAYED" || (entry.basis === "REHAB" && entry.isFallback)) {
    return `마지막 경기까지 ${days}일 · ${range}`;
  }
  if (entry.basis === "BEFORE_INJURY") return `다치기 전 ${days}일 · ${range}`;
  return null;
}

/** 시즌 합계의 다른 단계 한 줄: "마이너 85경기 · 타율 .262 · 3홈런", "메이저 4번 등판 · 평균자책점 9.00" */
export function otherTotalsLine(totals: LevelTotals, pitcher: boolean): string {
  const name = levelKo(totals.level);
  if (pitcher) {
    const extra = [totals.saves > 0 ? `세이브 ${totals.saves}` : null, totals.holds > 0 ? `홀드 ${totals.holds}` : null]
      .filter(Boolean)
      .join(" · ");
    return `${name} ${totals.games}번 등판 · 평균자책점 ${formatEra(totals.era)}${extra ? ` · ${extra}` : ""}`;
  }
  return `${name} ${totals.games}경기 · 타율 ${formatRate(totals.avg)}${totals.homeRuns > 0 ? ` · ${totals.homeRuns}홈런` : ""}`;
}
