"use client"; // 캔버스에 그리고 시간을 돌린다

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { GameLine, GamePlay } from "@/lib/api";
import { batterOf, batterUrls, carryOf, lightOf, parkUrl, runnersOn, type PitchKind, type ReplayAtBat } from "@/lib/atbat";
import LoadingDots from "@/components/LoadingDots";
import { INITIAL_STAGE, KIND_COLOR, KIND_INK, STAGE_HEIGHT, createStage, preload, type Stage, type StageState, type StageView } from "./atBatStage";

/** 그림을 이만큼 기다려도 다 못 받으면 받은 것만으로 첫 공을 던진다(느린 망에서도 기다리게 하지 않는다) */
const PRELOAD_WAIT_MS = 3000;
/**
 * 타자 그림 묶음을 이만큼 받으면 재생을 시작한다(네 묶음 가운데 셋: 두 장에 한 장까지). 마지막 묶음은 재생하는 동안 받는다.
 * 앞의 세 묶음은 장면을 촘촘하게 늘리기 전의 전체와 양이 비슷해(약 1.4MB), 장면을 늘리고도 첫 재생이 늦어지지 않는다
 */
const PLAY_AFTER_GROUPS = 3;

/** 고른 타석의 마지막 공 영상(▶ 영상). 받기·실패 안내는 경기 상세 창이 맡는다 */
type ClipControl = {
  /** 이 경기에 공 영상이 있는지(마이너 경기는 없다) */
  available: boolean;
  /** 받는 중인 타석의 공 번호 */
  loadingPlayId: string | null;
  /** 영상을 못 받은 타석과 그 까닭 */
  notice: { playId: string; text: string } | null;
  onPlay: (play: GamePlay) => void;
};

const HIT_BASES = new Map([
  ["single", 1],
  ["double", 2],
  ["triple", 3],
  ["home_run", 4],
]);

/** 처음 보일 타석: 타자는 가장 멀리 간 안타, 투수는 처음 잡은 삼진. 없으면 첫 타석 */
function startIndex(atBats: ReplayAtBat[], pitcher: boolean): number {
  if (pitcher) return Math.max(0, atBats.findIndex((atBat) => atBat.play.eventType.startsWith("strikeout")));
  let best = 0;
  let bases = 0;
  atBats.forEach((atBat, i) => {
    const reached = HIT_BASES.get(atBat.play.eventType) ?? 0;
    if (reached > bases) {
      bases = reached;
      best = i;
    }
  });
  return best;
}

/** 타석 결과 글자. 투수 경기의 타석은 상대 타자라 맞은 홈런은 '피홈런'이다(경기 상세 창의 타석 줄과 같다) */
const resultOf = (play: GamePlay, pitcher: boolean) => (pitcher && play.eventType === "home_run" ? "피홈런" : play.resultKo);

/** 번호 원. 무대 위에서는 px로 고정하고(fixed), 공 목록에서는 글자 크기 설정을 따른다 */
function Dot({ number, kind, fixed = false, waiting = false }: { number: number; kind: PitchKind; fixed?: boolean; waiting?: boolean }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-bold tabular-nums ${fixed ? "atbat-label size-[24px]" : "size-6 text-caption"} ${waiting ? "bg-surface-2 text-muted" : ""}`}
      style={waiting ? undefined : { background: KIND_COLOR[kind], color: KIND_INK[kind] }}
    >
      {number}
    </span>
  );
}

/** 볼카운트 등 한 줄: B ●●○ */
function Lamps({ name, lit, of, color }: { name: string; lit: number; of: number; color: string }) {
  return (
    <span className="flex items-center gap-[5px]">
      <b className="w-[9px] font-bold text-[#c3cad6]">{name}</b>
      {Array.from({ length: of }, (_, j) => (
        <i key={j} className="size-[9px] rounded-full" style={{ background: j < lit ? color : "rgba(255,255,255,.17)" }} />
      ))}
    </span>
  );
}

/** 주자: 1·2·3루 마름모 */
/** 주자를 글자로: '주자 없음', '1루', '1·3루', '만루' */
function basesText(on: boolean[]) {
  const bases = on.flatMap((runner, j) => (runner ? [j + 1] : []));
  if (bases.length === 0) return "주자 없음";
  return bases.length === 3 ? "만루" : `${bases.join("·")}루`;
}

function Bases({ on }: { on: boolean[] }) {
  const names = on.flatMap((runner, j) => (runner ? [`${j + 1}루`] : []));
  const spots: [number, number][] = [
    [23, 12],
    [15, 4.5],
    [7, 12],
  ];
  return (
    <svg viewBox="0 0 30 20" width="30" height="20" role="img" aria-label={`주자 ${names.join(" ") || "없음"}`}>
      {spots.map(([x, y], j) => (
        <rect key={j} x={x - 4} y={y - 4} width="8" height="8" rx="1" transform={`rotate(45 ${x} ${y})`} fill={on[j] ? "#f5b301" : "rgba(255,255,255,.26)"} />
      ))}
    </svg>
  );
}

/**
 * 타석 다시 보기: 타석을 고르면 그 타석에 들어온 공이 구장 그림 위에서 차례로 날아오고, 친 공이면 타구가 날아간 길까지 보인다.
 * 공·타구의 자리와 구속은 MLB 기록 그대로이고, 구장과 타자는 미리 만든 연출 그림이다(실제 구장·선수 모습이 아니다).
 * 무대 위 글자(점수·볼카운트·판정)는 그림에 맞춰 px에 묶는다(globals.css .atbat-*). 같은 내용이 글자 크기 설정을 따르는 아래 결과 줄·공 목록에 있다.
 * 공이 날아오는 움직임은 내용 자체라 길이 제한(300ms)을 따르지 않고, 동작 줄이기를 켜면 결과 장면만 보인다(UX-DIRECTION §4)
 */
export default function AtBatReplay({
  line,
  atBats,
  pitcher,
  video,
  onLeaveVideo,
  clip,
}: {
  line: GameLine;
  atBats: ReplayAtBat[];
  pitcher: boolean;
  /** 무대 자리에 대신 보일 영상(타석 ▶ 영상·하이라이트). 없으면 공 다시 보기 */
  video: ReactNode;
  /** 타석·공을 다시 골라 영상에서 나갈 때(받고 있던 영상도 그만둔다) */
  onLeaveVideo: () => void;
  clip: ClipControl;
}) {
  const [index, setIndex] = useState(() => startIndex(atBats, pitcher));
  const [stage, setStage] = useState<StageState>(INITIAL_STAGE);
  const zoneRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<HTMLCanvasElement>(null);
  const parkRef = useRef<HTMLCanvasElement>(null);
  const fieldLayerRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);
  /** '‹ 공 보기'로 영상에서 나왔는지. 그 버튼은 영상과 함께 사라지므로 포커스를 무대로 옮긴다 */
  const cameBack = useRef(false);
  const control = useRef<Pick<Stage, "play" | "show" | "pause" | "resume"> | null>(null);
  const noticeId = useId();

  // 같은 경기 기록을 다시 받아 타석 수가 줄어도(드물다) 범위를 벗어나지 않게 한다
  const atBat = atBats[Math.min(index, atBats.length - 1)];
  const { play, track, pitches } = atBat;
  const { uniform, bats } = batterOf(line, atBat, pitcher);
  const light = lightOf(line.startTimeKst);
  const showingVideo = video != null;

  useEffect(() => {
    const zone = zoneRef.current;
    const fieldCanvas = fieldRef.current;
    const park = parkRef.current;
    const fieldLayer = fieldLayerRef.current;
    if (!zone || !fieldCanvas || !park || !fieldLayer) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const made = createStage({ zone, field: fieldCanvas, park, fieldLayer, atBat, bats, uniform, light, celebrate: !pitcher && atBat.homeRun, calm, onChange: setStage });
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      made.play(0, true);
    };
    control.current = {
      play: (pitch, chain) => {
        started = true;
        made.resume();
        made.play(pitch, chain);
      },
      show: (view) => {
        started = true;
        made.resume();
        made.show(view);
      },
      pause: made.pause,
      resume: made.resume,
    };
    const timer = window.setTimeout(start, PRELOAD_WAIT_MS);
    const [first, ...rest] = batterUrls(uniform, light, atBat.pitches, bats);
    // 타구 화면 그림은 친 공이 있는 타석만 받는다. 촘촘한 외야 그림은 타구가 끝날 때쯤에야 쓰여서 뒤 묶음에 둔다
    const [second, ...last] = rest;
    const field = (view: "wide" | "far") => (atBat.hasHitPath ? [parkUrl(view, light)] : []);
    void preload([[parkUrl("zone", light), ...field("wide"), ...first], [...second, ...field("far")], ...last], made.redraw, (received) => {
      if (received >= PLAY_AFTER_GROUPS) start();
    });
    const observer = new ResizeObserver(made.resize);
    observer.observe(zone);
    return () => {
      started = true;
      window.clearTimeout(timer);
      observer.disconnect();
      made.destroy();
      control.current = null;
    };
  }, [atBat, bats, uniform, light, pitcher]);

  // 영상이 무대를 덮는 동안은 멈췄다가, 돌아오면 멈춘 곳부터 잇는다
  useEffect(() => {
    if (showingVideo) {
      cameBack.current = false;
      control.current?.pause();
      return;
    }
    control.current?.resume();
    if (cameBack.current) {
      cameBack.current = false;
      replayRef.current?.focus({ preventScroll: true });
    }
  }, [showingVideo]);

  // 고른 타석 칸이 가로 목록 가운데에 오게(투수 경기는 상대 타자가 스물을 넘는다)
  useEffect(() => {
    const scroller = tabsRef.current;
    const tab = scroller?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!scroller || !tab) return;
    scroller.scrollTo({ left: tab.offsetLeft - (scroller.clientWidth - tab.offsetWidth) / 2 });
  }, [index]);

  const select = (k: number) => {
    onLeaveVideo();
    if (k === index) {
      control.current?.play(0, true);
      return;
    }
    setIndex(k);
    setStage(INITIAL_STAGE);
  };
  const replay = (pitch: number, chain: boolean) => {
    onLeaveVideo();
    control.current?.play(pitch, chain);
  };
  const showView = (view: StageView) => control.current?.show(view);

  const lastPitch = pitches.length - 1;
  const current = stage.pitch >= 0 && stage.pitch <= lastPitch ? pitches[stage.pitch] : null;
  /** 타석이 끝났는지(마지막 공이 닿았다). 그때부터 점수·아웃·주자는 타석 뒤 값이다 */
  const ended = stage.arrived && stage.pitch >= lastPitch;
  // 볼카운트: 닿은 공까지. 날아오는 중이면 그 앞 공까지
  const counted = stage.arrived ? current : stage.pitch > 0 && stage.pitch <= lastPitch ? pitches[stage.pitch - 1] : null;
  const balls = Math.min(3, counted?.balls ?? 0);
  const strikes = Math.min(2, counted?.strikes ?? 0);
  const outs = track ? (ended ? track.outsAfter : track.outsBefore) : 0;
  const result = resultOf(play, pitcher);
  const title = `${play.inning}회 ${result}`;
  const bigCall = !pitcher && atBat.homeRun;
  const carry = carryOf(play);
  const batted =
    play.exitKmh != null
      ? [`타구 ${play.exitKmh}km/h`, play.launchAngle != null ? `발사각 ${play.launchAngle}°` : null, carry ? `${carry}m` : null]
          .filter(Boolean)
          .join(" · ")
      : null;
  const canClip = clip.available && play.playId != null;
  const clipLoading = play.playId != null && clip.loadingPlayId === play.playId;
  const clipNotice = play.playId != null && clip.notice?.playId === play.playId ? clip.notice.text : null;
  // 점수판 팀: 원정이 왼쪽. 마이너 경기는 팀 약칭이 없다
  const awayName = (line.home ? line.opponentAbbr : line.teamAbbr) ?? "원정";
  const homeName = (line.home ? line.teamAbbr : line.opponentAbbr) ?? "홈";
  const panel = "bg-[rgba(10,14,22,.74)] text-white backdrop-blur-md";
  // 점수판과 같은 내용(이닝 · 아웃 · 주자 · 점수)의 글자판. 큰 글씨에서만 무대 아래에 보인다
  const bases = runnersOn(atBat, ended);
  const situation = track
    ? [
        `${play.inning}회${play.top ? "초" : "말"}`,
        outs >= 3 ? "이닝 끝" : `${outs === 0 ? "무사" : `${outs}사`} ${basesText(bases)}`,
        `${awayName} ${ended ? track.awayScoreAfter : track.awayScoreBefore} : ${ended ? track.homeScoreAfter : track.homeScoreBefore} ${homeName}`,
      ].join(" · ")
    : null;

  return (
    <div>
      <div ref={tabsRef} role="group" aria-label={pitcher ? "상대 타자" : "타석"} className="no-scrollbar relative flex overflow-x-auto px-2">
        {atBats.map((each, k) => {
          const on = k === index;
          const label = resultOf(each.play, pitcher);
          return (
            <button
              key={`${each.play.playId ?? "x"}-${k}`}
              type="button"
              // 하나만 고르는 탭이라 aria-pressed(켬·끔) 대신 '지금 보는 타석'으로 알린다
              aria-current={on ? "true" : undefined}
              onClick={() => select(k)}
              className={`min-h-[max(3.125rem,44px)] min-w-[3.25rem] flex-[1_0_auto] border-b-[3px] px-1.5 py-1 text-label whitespace-nowrap ${on ? "border-accent text-foreground" : "border-transparent text-muted"}`}
            >
              <span className="block text-caption font-medium">{`${each.play.inning}회`}</span>
              <span className={`bold-reserve ${on ? "font-extrabold" : ""}`} data-text={label}>
                {label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="relative overflow-hidden bg-[#0b0f17] select-none" style={{ height: STAGE_HEIGHT }}>
        <canvas ref={zoneRef} role="img" aria-label={`${title} 투구 그림`} className="block h-full w-full" />
        <div ref={fieldLayerRef} className="pointer-events-none absolute inset-0 opacity-0">
          <canvas ref={parkRef} aria-hidden className="absolute inset-0 h-full w-full" />
          <canvas ref={fieldRef} aria-hidden className="absolute inset-0 h-full w-full" />
        </div>
        {!showingVideo && (
          <button
            ref={replayRef}
            type="button"
            aria-label={`${title} 처음부터 다시 보기`}
            onClick={() => replay(0, true)}
            className="absolute inset-0 rounded-none focus-visible:-outline-offset-2"
          />
        )}

        {track && (
          // 점수·이닝·주자·볼카운트. 타자가 서는 쪽 반대편 위에 둔다
          <div className={`pointer-events-none absolute top-2 min-w-[92px] atbat-caption rounded-[10px] px-[9px] pt-[7px] pb-2 font-semibold ${panel} ${bats === "L" ? "left-2" : "right-2"}`}>
            <div className="atbat-micro flex justify-between gap-2 text-[#c3cad6]">
              {[
                { name: awayName, score: ended ? track.awayScoreAfter : track.awayScoreBefore, before: track.awayScoreBefore },
                { name: homeName, score: ended ? track.homeScoreAfter : track.homeScoreBefore, before: track.homeScoreBefore },
              ].map((team, j) => (
                <span key={j} className="flex items-baseline gap-1">
                  {team.name}
                  {/* 타석이 끝나 점수가 바뀌면 숫자가 한 번 커졌다 돌아온다(key로 다시 그려 움직임을 다시 튼다).
                      투수 경기의 타석은 모두 상대 타자라 점수가 바뀌는 때는 실점뿐이다. 못한 순간은 꾸미지 않고 숫자만 바꾼다 */}
                  <b key={team.score} className={`atbat-figure font-bold text-white tabular-nums ${!pitcher && team.score !== team.before ? "atbat-score-pop" : ""}`}>
                    {team.score}
                  </b>
                </span>
              ))}
            </div>
            <div className="atbat-label mt-[7px] mb-1.5 flex items-center justify-between gap-2 border-t border-white/15 pt-1.5">
              <span>{`${play.inning}회${play.top ? "초" : "말"}`}</span>
              <Bases on={bases} />
            </div>
            <div role="img" aria-label={`볼 ${balls} 스트라이크 ${strikes} 아웃 ${outs}`} className="atbat-micro grid gap-1">
              <Lamps name="B" lit={balls} of={3} color="#2fd573" />
              <Lamps name="S" lit={strikes} of={2} color="#f5b301" />
              <Lamps name="O" lit={Math.min(2, outs)} of={2} color="#ff5a52" />
            </div>
          </div>
        )}

        {current && (
          // 몇 구째인지, 닿으면 판정·구종·구속. 같은 내용이 아래 공 목록에 있어 낭독기에는 숨긴다
          <div
            aria-hidden
            className={`atbat-label pointer-events-none absolute top-[10px] flex h-[34px] -translate-x-1/2 items-center gap-[7px] rounded-full whitespace-nowrap ${panel} ${stage.arrived ? "pr-[13px] pl-[5px]" : "px-[15px]"}`}
            style={{ left: `calc(50% ${bats === "L" ? "+" : "-"} 50px)` }}
          >
            {stage.arrived ? (
              <>
                <Dot number={stage.pitch + 1} kind={current.kind} fixed />
                <b className="font-bold">{current.label}</b>
                {(current.pitchKo || current.kmh != null) && (
                  <span className="text-[#d5dbe5]">
                    {current.pitchKo}
                    {current.kmh != null && (
                      <>
                        {" "}
                        <b className="atbat-figure font-bold text-white tabular-nums">{current.kmh}</b>km/h
                      </>
                    )}
                  </span>
                )}
              </>
            ) : (
              <b className="font-bold">{`${stage.pitch + 1}구`}</b>
            )}
          </div>
        )}

        {/* 타석 결과: 마지막 공이 닿으면 잠깐 크게(친 공은 타구가 끝까지 갔을 때) */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 text-center text-white transition-[opacity,translate] duration-300 ease-out-expo motion-reduce:transition-none ${bigCall ? "top-[60px]" : "top-[54px]"} ${stage.call ? "opacity-100" : "translate-y-1.5 opacity-0"}`}
        >
          <b className={`block ${bigCall ? "atbat-call-big" : "atbat-call"}`}>{result}</b>
        </div>

        {stage.stopped && atBat.hasHitPath && stage.pitch === lastPitch && !showingVideo && (
          <div role="group" aria-label="보는 화면" className="absolute right-1.5 bottom-[3px] flex">
            {(["zone", "field"] as const).map((view) => {
              const on = stage.view === view;
              return (
                <button key={view} type="button" aria-current={on ? "true" : undefined} onClick={() => showView(view)} className="flex h-[44px] items-center">
                  <span
                    className={`atbat-label px-3 py-[7px] ${view === "zone" ? "rounded-l-2xl" : "rounded-r-2xl"} ${on ? "bg-white font-bold text-[#14181f]" : "bg-[rgba(10,14,22,.78)] font-semibold text-white"}`}
                  >
                    {view === "zone" ? "투구" : "타구"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {showingVideo && (
          <div className="absolute inset-0 z-10 flex flex-col bg-[#0b0f17]">
            {/* 무대 높이가 px라 버튼 높이도 px로 묶는다(rem이면 큰 글씨에서 영상 아래 한 줄이 무대 밖으로 밀린다) */}
            <button
              type="button"
              onClick={() => {
                cameBack.current = true;
                onLeaveVideo();
              }}
              className="flex h-[44px] shrink-0 items-center self-start px-1.5"
            >
              <span className="atbat-label rounded-full bg-white/15 px-[11px] py-[7px] font-semibold text-white">‹ 공 보기</span>
            </button>
            {/* 영상(16:9)과 아래 한 줄이 무대 높이를 넘지 않게 폭을 묶는다 */}
            <div className="mx-auto w-full max-w-[426px]">{video}</div>
          </div>
        )}
      </div>

      {/* 큰 글씨에서는 글이 한 줄을 다 쓰고 영상 버튼이 아래 줄로 내려간다(글 칸의 기준 폭 12rem) */}
      <div className="flex flex-wrap items-start justify-between gap-x-2.5 gap-y-2 px-4 pt-3 pb-2.5">
        <div className="min-w-0 flex-[1_1_12rem]">
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-heading font-extrabold">{result}</span>
            {play.rbi > 0 && <span className="text-summary font-bold">{pitcher ? `${play.rbi}타점 허용` : `${play.rbi}타점`}</span>}
            {play.opponentName && <span className="text-meta text-muted">{`vs ${play.opponentName}`}</span>}
          </p>
          {batted && <p className="mt-0.5 text-meta text-muted tabular-nums">{batted}</p>}
          {situation && (
            // 무대 위 점수판은 px에 묶여 커지지 않는다. 큰 글씨에서는 같은 내용을 여기에 글자 크기 설정대로 보인다(낭독기는 점수판을 읽는다)
            <div aria-hidden className="atbat-large-text">
              <p className="pt-0.5 text-meta text-muted tabular-nums">{situation}</p>
            </div>
          )}
          {/* 영상을 못 받았을 때(없음·오류): 누른 버튼 옆에서 알린다. 흐린 기록 줄과 구분되게 본문색 */}
          {clipNotice && (
            <p id={noticeId} className="mt-1 text-meta text-pretty text-foreground">
              {clipNotice}
            </p>
          )}
        </div>
        {canClip && (
          <button
            type="button"
            aria-busy={clipLoading || undefined}
            aria-label={`${title} 영상 보기`}
            aria-describedby={clipNotice ? noticeId : undefined}
            onClick={() => clip.onPlay(play)}
            className="press tap-target min-h-11 shrink-0 rounded-full bg-accent px-4 text-button font-bold whitespace-nowrap text-accent-fg"
          >
            <LoadingDots loading={clipLoading}>▶ 영상</LoadingDots>
          </button>
        )}
      </div>

      {pitches.length > 0 && (
        <ol aria-label="들어온 공">
          {pitches.map((pitch, j) => {
            const on = j === stage.pitch;
            // 이어 보는 동안 아직 안 던진 공은 가린다(결과를 먼저 보이지 않는다)
            const waiting = stage.chain && (j > stage.pitch || (on && !stage.arrived));
            return (
              <li key={j} className="border-t border-line">
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  aria-label={waiting ? `${j + 1}구` : undefined}
                  onClick={() => replay(j, false)}
                  className={`flex min-h-[max(2.875rem,44px)] w-full items-center gap-x-2.5 rounded-none px-4 py-2 text-left focus-visible:-outline-offset-2 ${on ? "bg-accent-soft/60" : ""}`}
                >
                  <Dot number={j + 1} kind={pitch.kind} waiting={waiting} />
                  <span className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 ${waiting ? "invisible" : ""}`}>
                    <span className={`text-body ${on ? "font-extrabold" : "font-semibold"}`}>{pitch.label}</span>
                    {pitch.pitchKo && <span className="text-meta text-muted">{pitch.pitchKo}</span>}
                    <span className="ml-auto flex items-baseline gap-x-2.5 tabular-nums">
                      {pitch.kmh != null && (
                        <span className="text-body font-semibold">
                          {pitch.kmh}
                          <span className="ml-px text-caption font-medium">km/h</span>
                        </span>
                      )}
                      <span className="min-w-[1.875rem] text-right text-meta font-semibold text-muted">{pitch.count}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
