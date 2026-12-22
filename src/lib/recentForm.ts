import type { MyPlayer } from "@/lib/api";
import { signedPct } from "@/lib/leagueWords";

/**
 * 시즌 중 홈 선수 줄의 최근 폼(UX-DIRECTION §4 12-22 A3). 서버 값(타자 form, 투수 pitchingForm)을 선 하나와 오른쪽 글자로 바꾼다.
 * - 선: 점마다 그 경기(등판)까지 10경기(10등판)의 리그 평균 대비 값(100 = 평균). 타자 wRC+, 투수 ERA+
 * - 오른쪽: 마지막 점의 평균 대비 %('+58%'·'−16%')와 화살표. 타자는 최근 10경기 OPS가 그 전 10경기보다 .050 넘게 오르면 ▲,
 *   내리면 ▼, 그 사이 '–'. 투수는 최근 10등판 평균자책점이 그 전 10등판보다 0.5 넘게 낮으면 ▲, 높으면 ▼
 * - 표본이 적으면(타자 최근 10경기 25타석 아래, 투수 최근 10등판 24아웃 아래) 글자 대신 '타석 적음'·'이닝 적음', 선은 옅게
 */
type Trend = "up" | "down" | "flat" | "none";

export interface RecentFormView {
  /** 리그 평균 대비 값, 오래된 것부터 */
  values: number[];
  pitcher: boolean;
  /** 표본이 적다: 글자는 few 말, 선은 옅게 */
  few: boolean;
  /** 마지막 점의 평균 대비 %. few면 null */
  pct: string | null;
  /** few면 null. 그 전 10경기 값이 없으면(20경기가 안 됨) none: 화살표를 두지 않고 비교도 읽지 않는다 */
  trend: Trend | null;
  /** 오른쪽 글자 대신 쓰는 말 */
  fewText: string;
  /** 화면 낭독기에 읽을 한 줄 */
  spoken: string;
}

/** 타자: 최근 10경기 타석이 이만큼 안 되면 '타석 적음' */
const MIN_PA = 25;
/** 투수: 최근 10등판 아웃이 이만큼(8이닝) 안 되면 '이닝 적음' */
const MIN_OUTS = 24;
/** 타자 화살표: 10경기 전보다 OPS가 이만큼 넘게 달라져야 ▲·▼ */
const OPS_STEP = 0.05;
/** 투수 화살표: 10등판 전보다 평균자책점이 이만큼 넘게 달라져야 ▲·▼ */
const ERA_STEP = 0.5;

/** 줄에 그릴 최근 폼. 서버 값이 없거나(10경기 안 됨) 점이 없으면 null */
export function recentForm(entry: MyPlayer): RecentFormView | null {
  const hit = entry.form;
  const pitch = entry.pitchingForm;
  if (hit && hit.points.length > 0) {
    const few = hit.plateAppearances < MIN_PA;
    const trend =
      hit.ops == null || hit.previousOps == null
        ? "none"
        : hit.ops - hit.previousOps > OPS_STEP
          ? "up"
          : hit.previousOps - hit.ops > OPS_STEP
            ? "down"
            : "flat";
    return view(
      hit.points.map((p) => p.wrcPlus),
      false,
      few,
      trend,
    );
  }
  if (pitch && pitch.points.length > 0) {
    const few = pitch.outs < MIN_OUTS;
    // 평균자책점은 낮을수록 좋아서 내려가면 ▲
    const trend =
      pitch.era == null || pitch.previousEra == null
        ? "none"
        : pitch.previousEra - pitch.era > ERA_STEP
          ? "up"
          : pitch.era - pitch.previousEra > ERA_STEP
            ? "down"
            : "flat";
    return view(
      pitch.points.map((p) => p.eraPlus),
      true,
      few,
      trend,
    );
  }
  return null;
}

function view(raw: number[], pitcher: boolean, few: boolean, trend: Trend): RecentFormView {
  // 오른쪽 %(signedPct)와 같은 0~300으로 가둔다. 무실점 등판의 ERA+ 수천 같은 값 하나에 나머지 점이 눌리지 않게
  const values = raw.map((v) => Math.max(0, Math.min(300, v)));
  const last = values[values.length - 1];
  const pct = signedPct(last);
  const span = pitcher ? "최근 20등판" : "최근 20경기";
  const fewText = pitcher ? "이닝 적음" : "타석 적음";
  const word = trend === "up" ? "나아지는 중" : trend === "down" ? "내려가는 중" : "그대로";
  const diff = Math.max(0, Math.min(300, Math.round(last))) - 100;
  const vsAverage = diff === 0 ? "리그 평균과 같음" : `리그 평균보다 ${Math.abs(diff)}% ${diff > 0 ? "위" : "아래"}`;
  const compare = trend === "none" ? "" : `, 10${pitcher ? "등판" : "경기"} 전보다 ${word}`;
  const spoken = few ? `${span} 흐름, ${fewText}` : `${span} 흐름, ${vsAverage}${compare}`;
  return { values, pitcher, few, pct: few ? null : pct, trend: few ? null : trend, fewText, spoken };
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
