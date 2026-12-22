"use client"; // 줄을 누르면 창을 열고, 창이 열릴 때 경기 목록을 받고, 큰 선을 문질러 점을 고르는 상태가 있어서 클라이언트 컴포넌트다.

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import BottomSheet from "@/components/BottomSheet";
import Chevron from "@/components/Chevron";
import Words from "@/components/Words";
import { formatMonthDay, formatSummary, kstDayKey } from "@/lib/format";
import {
  HITTER_POINTS,
  PITCHER_POINTS,
  formRange,
  matchFormGames,
  pointWords,
  type FormGame,
  type RecentFormView,
} from "@/lib/recentForm";
import { useHistorySheet } from "@/lib/useHistorySheet";
import FormLine, { formX } from "./FormLine";

/** 폼이 없는 줄(부상·FA·10경기 안 됨)의 창에 보일 마지막 경기 */
export interface FormSheetGame {
  /** '9월 21일 LA 다저스전 1 - 3 패'처럼 이미 만든 말 */
  head: string;
  summary: string;
}

const RESULT_KO = { W: "승", L: "패", T: "무" } as const;

/** '9월 21일 LA 다저스전 1 - 3 패'. 단계(트리플A)는 소속 줄과 큰 말이 이미 말해 붙이지 않는다 */
function gameHead(game: FormGame): string {
  const day = kstDayKey(game.startTimeKst);
  const score = game.teamScore != null && game.opponentScore != null ? ` ${game.teamScore} - ${game.opponentScore}` : "";
  const result = game.result ? ` ${RESULT_KO[game.result]}` : "";
  return `${day ? `${formatMonthDay(day)} ` : ""}${game.postseason ? "포스트시즌 " : ""}${game.opponentKo ?? ""}전${score}${result}`;
}

/**
 * 홈 '최근 폼' 한 줄과 그 창(UX-DIRECTION §4 12-22 1안). 줄은 사진·이름·작은 선(label, 서버에서 그린다)뿐이고, 누르면 아래 창
 * (640px 이상은 가운데 창)에 이름·소속 → '최근 10경기' 말 → 그 경기 날짜·상대·점수·승패 → 한 줄 기록 → 큰 선 → 영상·선수 페이지를 둔다.
 * 큰 선을 손가락으로 문지르거나(가로) 화살표 키로 점을 옮기면 위 말과 경기가 그 점으로 바뀐다('이날까지 10경기').
 * 경기 기록은 폼 점에 없어 창을 열 때 그 선수의 경기 목록을 받아(GET /players/{id}/form-games) 날짜로 짝짓는다. 홈 첫 화면 요청은 늘지 않는다.
 */
export default function FormSheetRow({
  playerId,
  nameKo,
  team,
  notes,
  view,
  lastGame,
  clipHref,
  className,
  ariaLabel,
  label,
}: {
  playerId: number;
  nameKo: string;
  /** 이름 옆 소속('밀워키 산하') */
  team: string | null;
  /** 소속 아래 작은 줄들(선발·교체, 'n일째', 콜업·복귀) */
  notes: string[];
  view: RecentFormView | null;
  /** 폼이 없는 줄에서 보일 마지막 경기(또는 '부상자 명단' 같은 상태 말만) */
  lastGame: FormSheetGame | null;
  /** 마지막 경기 영상 주소. 없으면 버튼을 두지 않는다 */
  clipHref: string | null;
  className: string;
  /** 버튼 이름: '이정후 (내 선수), 최근 20경기 흐름, …'. 안 글자를 이으면 '이정후최근'처럼 붙어 읽혀서 따로 준다 */
  ariaLabel: string;
  label: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { open, openSheet, close } = useHistorySheet(`korleaguerForm${playerId}`, buttonRef);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        onClick={openSheet}
        className={className}
      >
        {label}
      </button>
      {open && (
        <BottomSheet title={nameKo} onClose={close}>
          <div className="pb-3">
            {(team || notes.length > 0) && (
              <p className="-mt-0.5 text-meta text-muted">
                <Words text={[team, ...notes].filter(Boolean).join(" · ")} />
              </p>
            )}
            {view ? (
              // 창을 연 채 새 점이 붙으면(앱 복귀 새로 고침) 고른 점과 받은 경기를 처음부터: 마지막 점 날짜·개수로 다시 만든다
              <FormDetail key={`${view.dates.length}-${view.dates[view.dates.length - 1]}`} playerId={playerId} view={view} />
            ) : (
              lastGame && (
                <div className="mt-4 space-y-0.5">
                  <p className="text-summary text-muted">
                    <Words text={lastGame.head} />
                  </p>
                  {lastGame.summary && (
                    <p className="text-reading">
                      <Words text={lastGame.summary} />
                    </p>
                  )}
                </div>
              )
            )}
            <div className="mt-5 flex flex-col gap-2">
              {clipHref && (
                <Link
                  href={clipHref}
                  className="press flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-2 text-button text-foreground"
                >
                  <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
                    <path d="M5 3.5v9l7.5-4.5z" />
                  </svg>
                  마지막 경기 영상
                </Link>
              )}
              <Link
                href={`/players/${playerId}`}
                className="press flex h-12 items-center justify-center gap-1 rounded-xl text-button text-accent-ink"
              >
                선수 페이지
                <Chevron small />
              </Link>
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}

/** 창 안 최근 폼: 고른 점의 말·경기와 큰 선 */
function FormDetail({ playerId, view }: { playerId: number; view: RecentFormView }) {
  const last = view.values.length - 1;
  const [active, setActive] = useState(last);
  const [games, setGames] = useState<(FormGame | null)[] | null>(null);
  const [failed, setFailed] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);
  /** 누른 자리와, 가로로 움직여 점 고르기를 시작했는지. 세로로 밀면(창 스크롤) 점을 바꾸지 않는다 */
  const pressRef = useRef<{ x: number; y: number; scrubbing: boolean } | null>(null);
  const descId = useId();

  useEffect(() => {
    const controller = new AbortController();
    // 주소에 마지막 점 날짜를 붙인다: 새 점이 생기면 브라우저가 저장해 둔(60초) 옛 목록을 쓰지 않는다
    const to = view.dates[view.dates.length - 1];
    fetch(`/players/${playerId}/form-games?to=${to}`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<FormGame[]>) : Promise.reject(new Error(String(r.status)))))
      .then((list) => setGames(matchFormGames(view, list)))
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setFailed(e instanceof Error);
      });
    return () => controller.abort();
  }, [playerId, view]);

  const unit = view.pitcher ? "등판" : "경기";
  const game = games?.[active] ?? null;
  const words = pointWords(view, active, game);
  const { lo, hi } = formRange(view.values);
  const avgTop = (1 - (100 - lo) / (hi - lo)) * 100;

  /** 손가락 가로 위치 → 가장 가까운 점 */
  const pick = (clientX: number) => {
    const box = chartRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const at = (clientX - box.left) / box.width;
    let best = 0;
    for (let i = 1; i < view.values.length; i++) {
      if (Math.abs(formX(i, view.values.length) - at) < Math.abs(formX(best, view.values.length) - at)) best = i;
    }
    setActive(best);
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    pressRef.current = { x: e.clientX, y: e.clientY, scrubbing: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    if (!press) return;
    if (!press.scrubbing) {
      const dx = Math.abs(e.clientX - press.x);
      // 가로로 6px 넘게, 세로보다 많이 움직였을 때부터 고른다
      if (dx < 6 || dx < Math.abs(e.clientY - press.y)) return;
      press.scrubbing = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    pick(e.clientX);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    pressRef.current = null;
    // 거의 움직이지 않고 뗐으면 누른 점 하나를 고른다(탭)
    if (press && !press.scrubbing && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) pick(e.clientX);
  };
  /** 세로로 밀어 브라우저가 스크롤을 가져가면 점을 바꾸지 않고 끝낸다 */
  const onCancel = () => {
    pressRef.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? active - 1
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? active + 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next == null) return;
    e.preventDefault();
    setActive(Math.max(0, Math.min(last, next)));
  };

  // 날짜는 경기를 찾았으면 다른 화면처럼 한국 날짜. 받는 중이면 비우고(받은 뒤 하루씩 바뀌지 않게), 받지 못했거나 그 경기를
  // 못 찾았으면 점 날짜(미국 날짜)라 '(미국)'을 붙인다(DESIGN 날짜 규칙)
  const dayOf = (i: number): string | null => {
    const g = games?.[i];
    const kst = g ? kstDayKey(g.startTimeKst) : null;
    if (kst) return formatMonthDay(kst);
    if (!games && !failed) return null;
    return `${formatMonthDay(view.dates[i])}(미국)`;
  };
  const dayText = dayOf(active);
  const valueText = `${dayText ? `${dayText}까지` : active === last ? "최근" : "이날까지"} 10${unit} ${words ? words.text : view.fewText}`;

  return (
    <div className="mt-4">
      <p className="text-meta text-muted">{active === last ? `최근 10${unit}` : `이날까지 10${unit}`}</p>
      <p className="mt-0.5 text-display tabular-nums">
        {words ? (
          <>
            {words.lead}
            {words.num && <span className={words.tone === "up" ? "text-accent-ink" : ""}>{words.num}</span>}
            {words.tail}
          </>
        ) : (
          <span className="text-muted">{view.fewText}</span>
        )}
      </p>
      {/* 경기 두 줄은 받기 전에도 자리를 잡아 둬서 받은 뒤 큰 선이 밀려 내려가지 않는다 */}
      <div className="mt-1.5 min-h-[3.25rem] space-y-0.5" aria-live="polite">
        {game ? (
          <>
            <p className="text-body text-muted tabular-nums">
              <Words text={gameHead(game)} />
            </p>
            <p className="text-reading">
              <Words text={formatSummary(game.summary)} />
            </p>
          </>
        ) : (
          <p className="text-body text-muted">{games || failed ? dayText : "\u00a0"}</p>
        )}
      </div>
      {/* 큰 선 오른쪽 옆 칸(2.25rem)에 점선 이름표 '평균'. 선 위에 두면 선과 겹쳤다 */}
      <div className="relative mt-4 pr-9">
      {/* 큰 선. 가로로 문지르면 점을 고르고, 세로로 밀면 창이 스크롤된다(touch-action: pan-y). 끌어 닫기는 창 머리에만 있어 부딪히지 않는다 */}
      <div
        ref={chartRef}
        role="slider"
        tabIndex={0}
        aria-label={`최근 ${view.pitcher ? PITCHER_POINTS : HITTER_POINTS}${unit} 흐름`}
        aria-valuemin={1}
        aria-valuemax={view.values.length}
        aria-valuenow={active + 1}
        aria-valuetext={valueText}
        aria-describedby={descId}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onKeyDown={onKey}
        className="relative h-40 touch-pan-y select-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        <FormLine uid={`sheet-form-${playerId}`} values={view.values} few={view.few} active={active} strokeWidth={2.5} />
      </div>
      <span
        aria-hidden
        className="absolute right-0 -translate-y-1/2 text-caption text-muted"
        style={{ top: `calc(${(avgTop / 100).toFixed(4)} * 10rem)` }}
      >
        평균
      </span>
      </div>
      <p id={descId} className="sr-only">
        좌우 화살표로 점을 옮기면 그날까지 10{unit}의 기록을 읽습니다
      </p>
      <div aria-hidden className="mt-1.5 mr-9 flex justify-between text-caption text-muted tabular-nums">
        <span>{dayOf(0) ?? "\u00a0"}</span>
        <span>{dayOf(last)}</span>
      </div>
    </div>
  );
}
