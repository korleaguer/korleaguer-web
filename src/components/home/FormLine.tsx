import { formRange, type RecentFormView } from "@/lib/recentForm";
import { smoothPath } from "./MonthLine";

/** 그림 좌표(viewBox). 실제 폭은 칸을 따라 늘고(preserveAspectRatio="none") 높이는 44px 그대로다 */
const W = 200;
const H = 44;
/** 끝점이 오른쪽 끝에 잘리지 않게 남기는 자리 */
const PAD_R = 5;
const PAD_L = 3;

/**
 * 시즌 중 홈 선수 줄 아래의 최근 폼 선(UX-DIRECTION §4 12-22 A3). 이름 시작점부터 줄 끝까지 선 한 줄 + 오른쪽 '−16% ▲' 하나.
 * 점선 = 리그 평균, 위는 파랑·아래는 회색 그라데이션 칠, 끝점. 세로 범위는 선수마다 자기 범위(formRange).
 * 표본이 적으면 선을 옅게 하고 오른쪽은 '타석 적음'·'이닝 적음'.
 * view가 null이면(이번 시즌 10경기가 안 됨) 같은 층의 다른 줄과 높이를 맞추려 평균 점선만 두고 '경기 적음'·'등판 적음'을 쓴다.
 * 그림은 화면 낭독기에서 숨기고 id 붙은 글로 읽힌다(줄 링크의 aria-describedby).
 * 폭이 바뀌어도 선 굵기와 점 모양이 그대로이도록 선은 non-scaling-stroke, 끝점은 SVG 밖 HTML이다(MonthLine과 같은 방식).
 */
export default function FormLine({ id, uid, view, pitcher }: { id: string; uid: string; view: RecentFormView | null; pitcher: boolean }) {
  const values = view?.values ?? [];
  const { lo, hi } = values.length > 0 ? formRange(values) : { lo: 60, hi: 140 };
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * H;
  const x = (i: number) => (values.length === 1 ? W - PAD_R : PAD_L + (i * (W - PAD_L - PAD_R)) / (values.length - 1));
  const pts = values.map((v, i) => ({ x: x(i), y: y(v) }));
  const y100 = y(100);
  const line = pts.length > 1 ? smoothPath(pts) : null;
  const area = line ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${y100.toFixed(1)} L${pts[0].x.toFixed(1)},${y100.toFixed(1)} Z` : null;
  const last = pts.length > 0 ? pts[pts.length - 1] : null;
  const faint = view == null || view.few;
  // 표본 적음은 같은 파랑을 옅게(시안 #93b4f5). 색을 새로 만들지 않는다
  const stroke = "var(--accent)";
  const strokeOpacity = faint ? 0.45 : 1;

  return (
    <div className="flex min-w-0 basis-full items-center gap-2 pl-[calc(44px+0.75rem)] @max-[18rem]:pl-0">
      <span id={id} className="sr-only">
        {view ? view.spoken : pitcher ? "등판 적음, 최근 흐름 없음" : "경기 적음, 최근 흐름 없음"}
      </span>
      <div aria-hidden className="relative h-11 min-w-0 flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id={`${uid}-up`} x1="0" y1="0" x2="0" y2={y100} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="var(--accent)" stopOpacity={faint ? 0.2 : 0.38} />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id={`${uid}-down`} x1="0" y1={y100} x2="0" y2={H} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="var(--muted)" stopOpacity="0.06" />
              <stop offset="1" stopColor="var(--muted)" stopOpacity={faint ? 0.2 : 0.32} />
            </linearGradient>
            <clipPath id={`${uid}-above`}>
              <rect width={W} height={Math.max(0, y100)} />
            </clipPath>
            <clipPath id={`${uid}-below`}>
              <rect y={y100} width={W} height={Math.max(0, H - y100)} />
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
          {line && (
            <path
              d={line}
              fill="none"
              stroke={stroke}
              strokeOpacity={strokeOpacity}
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {last && (
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
            style={{
              left: `${((last.x / W) * 100).toFixed(2)}%`,
              top: `${((last.y / H) * 100).toFixed(2)}%`,
              background: faint ? "color-mix(in srgb, var(--accent) 45%, var(--surface))" : "var(--accent)",
            }}
          />
        )}
      </div>
      <FormLabel view={view} pitcher={pitcher} />
    </div>
  );
}

/** 오른쪽 글자: '−16% ▲'. 표본 적음·값 없음은 흐린 말 */
function FormLabel({ view, pitcher }: { view: RecentFormView | null; pitcher: boolean }) {
  if (!view || view.pct == null) {
    const text = view ? view.fewText : pitcher ? "등판 적음" : "경기 적음";
    return (
      <span aria-hidden className="shrink-0 text-label whitespace-nowrap text-muted">
        {text}
      </span>
    );
  }
  const arrow = view.trend === "up" ? "▲" : view.trend === "down" ? "▼" : view.trend === "flat" ? "–" : null;
  return (
    <span aria-hidden className="shrink-0 text-label font-bold whitespace-nowrap text-foreground tabular-nums">
      {view.pct}
      {arrow && (
        <>
          {" "}
          <span className={view.trend === "up" ? "text-accent-ink" : "text-muted"}>{arrow}</span>
        </>
      )}
    </span>
  );
}
