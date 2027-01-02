import { formRange } from "@/lib/recentForm";
import { smoothPath } from "./MonthLine";

/** 그림 좌표(viewBox). 실제 폭·높이는 감싼 칸을 따라 늘어난다(preserveAspectRatio="none") */
const W = 200;
const H = 40;
/** 끝점이 오른쪽 끝에 잘리지 않게 남기는 자리 */
const PAD_R = 5;
const PAD_L = 3;

/** i번째 점의 가로 위치(0~1). 창의 문지르기가 손가락 위치를 점으로 바꿀 때도 쓴다 */
export function formX(i: number, count: number): number {
  return (count === 1 ? W - PAD_R : PAD_L + (i * (W - PAD_L - PAD_R)) / (count - 1)) / W;
}

/**
 * 최근 폼 선 그림(UX-DIRECTION §4 12-22 1안). 홈 줄의 작은 선과 창의 큰 선이 같이 쓴다. 글자는 없고 화면 낭독기에서 숨긴다
 * (읽을 말은 부르는 쪽이 둔다). 점선 = 리그 평균, 위는 파랑·아래는 회색 그라데이션 칠과 선 색, 끝점. 세로 범위는 선수마다 자기 범위(formRange).
 * 표본이 적으면(few) 칠과 선을 옅게. active: 창에서 고른 점(그 자리에 세로선과 점). 없으면 마지막 점에 점.
 * 폭이 바뀌어도 선 굵기와 점 모양이 그대로이도록 선은 non-scaling-stroke, 점은 SVG 밖 HTML이다(MonthLine과 같은 방식).
 * 부르는 쪽이 높이를 정한 relative 칸 안에 넣는다.
 */
export default function FormLine({
  uid,
  values,
  few,
  active = null,
  strokeWidth = 2,
}: {
  /** 그라데이션·잘라내기 id 앞머리. 한 페이지에서 그림마다 달라야 한다 */
  uid: string;
  values: readonly number[];
  few: boolean;
  active?: number | null;
  strokeWidth?: number;
}) {
  const { lo, hi } = formRange(values);
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * H;
  const pts = values.map((v, i) => ({ x: formX(i, values.length) * W, y: y(v) }));
  const y100 = y(100);
  const line = pts.length > 1 ? smoothPath(pts) : null;
  const area = line ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${y100.toFixed(1)} L${pts[0].x.toFixed(1)},${y100.toFixed(1)} Z` : null;
  const dotIndex = active ?? pts.length - 1;
  const dot = dotIndex >= 0 && dotIndex < pts.length ? pts[dotIndex] : null;
  const dotUp = values[dotIndex] >= 100;
  // 표본 적음은 같은 색을 옅게. 색을 새로 만들지 않는다
  const fade = few ? 0.45 : 1;

  return (
    <div aria-hidden className="absolute inset-0">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={`${uid}-up`} x1="0" y1="0" x2="0" y2={y100} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--accent)" stopOpacity={few ? 0.14 : 0.24} />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id={`${uid}-down`} x1="0" y1={y100} x2="0" y2={H} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--muted)" stopOpacity="0.06" />
            <stop offset="1" stopColor="var(--muted)" stopOpacity={few ? 0.12 : 0.2} />
          </linearGradient>
          <clipPath id={`${uid}-above`}>
            <rect x="-10" y="-10" width={W + 20} height={Math.max(0, y100 + 10)} />
          </clipPath>
          <clipPath id={`${uid}-below`}>
            <rect x="-10" y={y100} width={W + 20} height={Math.max(0, H - y100 + 10)} />
          </clipPath>
        </defs>
        {area && (
          <>
            <path d={area} fill={`url(#${uid}-up)`} clipPath={`url(#${uid}-above)`} />
            <path d={area} fill={`url(#${uid}-down)`} clipPath={`url(#${uid}-below)`} />
          </>
        )}
        <line
          x1="0"
          x2={W}
          y1={y100}
          y2={y100}
          stroke="var(--muted)"
          strokeOpacity="0.55"
          strokeDasharray="3 3"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        {active != null && dot && (
          <line x1={dot.x} x2={dot.x} y1="0" y2={H} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        )}
        {/* 선 색: 평균 위는 파랑, 아래는 회색. 같은 선을 두 번 그려 위·아래로 잘라낸다 */}
        {line &&
          (["above", "below"] as const).map((side) => (
            <path
              key={side}
              d={line}
              fill="none"
              stroke={side === "above" ? "var(--accent)" : "var(--muted)"}
              strokeOpacity={fade}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              clipPath={`url(#${uid}-${side})`}
            />
          ))}
      </svg>
      {dot && (
        <span
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
          style={{
            left: `${((dot.x / W) * 100).toFixed(2)}%`,
            top: `${((dot.y / H) * 100).toFixed(2)}%`,
            background: `color-mix(in srgb, ${dotUp ? "var(--accent)" : "var(--muted)"} ${few ? 45 : 100}%, var(--surface))`,
          }}
        />
      )}
    </div>
  );
}
