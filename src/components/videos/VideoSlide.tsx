"use client"; // 영상 재생·멈춤과 진행 막대를 브라우저에서 다뤄야 해서 클라이언트 컴포넌트다.

import Link from "next/link";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { GameHighlight, GameLine } from "@/lib/api";
import { HLS_ENGINE, hlsPlayback } from "@/lib/hls";
import { formatDate, formatSummary } from "@/lib/format";
import PlayerAvatar from "@/components/PlayerAvatar";
import ScoreText from "@/components/ScoreText";
import Words from "@/components/Words";

const RESULT_WORD = { W: "승", L: "패", T: "무" } as const;

/**
 * 영상 한 장이 쓰는 칸. 영상 페이지가 서버 응답에서 이것만 골라 브라우저로 넘긴다(이슈 #518).
 * 타격·투구 기록 같은 다른 칸까지 넘기면 영상 수만큼 페이지가 무거워진다.
 */
export interface SlideVideo {
  game: Pick<
    GameLine,
    | "playerId"
    | "gameId"
    | "nameKo"
    | "photoUrl"
    | "teamAbbr"
    | "photoTeamAbbr"
    | "startTimeKst"
    | "opponentKo"
    | "summary"
    | "teamScore"
    | "opponentScore"
    | "result"
  >;
  highlight: GameHighlight;
}

type HlsVideo = typeof import("@videojs/react/media/hlsjs-video").HlsJsVideo;
/** 받아 둔 HLS 플레이어 부품. hls.js가 커서(약 640KB) 첫 로딩에 넣지 않고 영상을 띄울 때 받는다(이슈 #518) */
let hlsVideo: HlsVideo | undefined;
let hlsVideoLoading: Promise<HlsVideo> | undefined;

function loadHlsVideo(): Promise<HlsVideo> {
  hlsVideoLoading ??= import("@videojs/react/media/hlsjs-video").then(
    (module) => {
      hlsVideo = module.HlsJsVideo;
      return hlsVideo;
    },
    (error: unknown) => {
      // 받지 못했으면(연결 끊김 등) 다음 장에서 다시 받는다
      hlsVideoLoading = undefined;
      throw error;
    },
  );
  return hlsVideoLoading;
}

interface Props {
  item: SlideVideo;
  /** 지금 화면에 보이는 영상이면 true: 이것만 튼다 */
  active: boolean;
  /** 지금 영상과 앞뒤 하나면 true: 플레이어를 미리 띄운다. 나머지는 대표 사진만 둔다(데이터·메모리를 아낀다) */
  near: boolean;
  /** 바로 다음 영상이면 true: 앞부분을 미리 받아 둬서 넘기자마자 이어서 튼다(이슈 #531) */
  ahead: boolean;
  muted: boolean;
  onToggleMute: () => void;
  /** MLB 영어 자막을 보이면 true. 기본은 끄고 CC 단추로 켠다. 목록 전체가 같은 값을 쓴다(이슈 #547) */
  captions: boolean;
  onToggleCaptions: () => void;
  /** 동작 줄이기 설정이면 true: 저절로 틀지 않고 누르면 튼다 */
  reducedMotion: boolean;
  /** 첫 화면이면 true: 사진을 바로 받는다 */
  eager: boolean;
}

/**
 * 영상 메뉴의 영상 한 장(이슈 #528, 사용자 12-09 "유튜브나 인스타 쇼츠마냥 화면이 쇼츠로 꽉 찼으면").
 * 영상이 칸 전체를 채운다: 가로 영상의 가운데를 세로로 잘라 꽉 채운다(화면 CSS로만 자른다. MLB 영상을 다시 만들어 올리지 않는다).
 * ⤢를 누르면 원본 비율로 본다. 영상 아래쪽 위에 정보를 겹친다: 선수, 날짜·상대, 제목, 그 경기 한 줄 기록, 경기 기록으로 가는 링크.
 * memo: 지금 영상이 바뀌면 목록이 다시 그려지는데, 지금·앞뒤가 바뀐 장만 다시 그린다(이슈 #518)
 */
export default memo(function VideoSlide({
  item,
  active,
  near,
  ahead,
  muted,
  onToggleMute,
  captions,
  onToggleCaptions,
  reducedMotion,
  eager,
}: Props) {
  const { game, highlight } = item;
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const title = highlight.titleKo || highlight.title || "";
  const result = game.result ? RESULT_WORD[game.result] : null;
  const date = formatDate(game.startTimeKst);
  const opponent = game.opponentKo ? `vs ${game.opponentKo}` : null;

  return (
    <article
      aria-label={title.includes(game.nameKo) ? title : `${game.nameKo} ${title}`.trim()}
      className="relative h-full overflow-hidden bg-black text-white"
    >
      {near ? (
        <Player
          item={item}
          active={active}
          ahead={ahead}
          muted={muted}
          captions={captions}
          fit={fit}
          reducedMotion={reducedMotion}
        />
      ) : (
        <Poster url={highlight.imageUrl} fit={fit} eager={eager} />
      )}
      {/* 정보는 영상 아래쪽 위에 겹친다. 글자 뒤(위로 흐려지는 4rem을 뺀 곳)는 늘 80% 넘게 어둡게 깔아
          흰 장면 위에서도 흐린 글자(neutral-300)까지 대비 4.5:1을 지킨다.
          누르면 뒤 영상이 멈추고 틀리도록 겹친 칸은 누름을 흘려보내고, 링크와 버튼만 받는다.
          아이폰 앱은 영상이 아래 탭 막대 밑까지 깔리므로 그만큼(--app-tab-bar) 띄운다 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.9),rgb(0_0_0/0.8)_calc(100%-4rem),transparent)] pt-16 pb-5 in-ios-app:pb-[calc(var(--app-tab-bar)+0.75rem)]">
        <div className="flex items-end gap-2 pl-4 pr-2 sm:pl-5">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-3">
              <PlayerAvatar
                nameKo={game.nameKo}
                photoUrl={game.photoUrl ?? null}
                teamAbbr={game.teamAbbr ?? null}
                photoTeamAbbr={game.photoTeamAbbr}
                size={44}
                eager={eager}
              />
              <div className="min-w-0">
                <p className="text-heading">{game.nameKo}</p>
                <p className="text-meta text-neutral-300">{[date, opponent].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            {title && <h2 className="text-title">{title}</h2>}
            <p className="text-body text-neutral-100">
              <Words text={formatSummary(game.summary)} />
              {game.teamScore != null && (
                <>
                  {" · "}
                  <ScoreText line={game} />
                  {result && ` ${result}`}
                </>
              )}
            </p>
            <p className="flex flex-wrap items-center gap-x-1 text-meta text-neutral-300">
              {highlight.durationSec != null && <span>{`${formatDuration(highlight.durationSec)} ·`}</span>}
              <span>MLB 영상 ·</span>
              <Link
                href={`/players/${game.playerId}?game=${game.gameId}`}
                className="pointer-events-auto inline-flex min-h-11 items-center font-semibold text-blue-300 hover:underline"
              >
                경기 기록 ›
              </Link>
            </p>
          </div>
          <div className="pointer-events-auto flex shrink-0 flex-col gap-1 pb-1">
            <RoundButton label={muted ? "소리 켜기" : "소리 끄기"} onClick={onToggleMute}>
              {muted ? <SpeakerOffIcon /> : <SpeakerIcon />}
            </RoundButton>
            <RoundButton label="자막" pressed={captions} onClick={onToggleCaptions}>
              <CaptionsIcon />
            </RoundButton>
            <RoundButton
              label="원본 비율로 보기"
              pressed={fit === "contain"}
              onClick={() => setFit((f) => (f === "cover" ? "contain" : "cover"))}
            >
              <FitIcon />
            </RoundButton>
          </div>
        </div>
      </div>
    </article>
  );
});

/** 동작 줄이기 설정인지(브라우저에서만 안다) */
function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 30 → "0:30" */
function formatDuration(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function Poster({ url, fit, eager }: { url: string | null; fit: "cover" | "contain"; eager: boolean }) {
  if (!url) return null;
  return (
    // MLB 서버 사진이라 next/image 변환을 거치지 않는다(경기 상세 창과 같다).
    // 아직 받는 중이면 숨겼다가 받으면 0.2초에 걸쳐 나타난다. 검은 화면에서 사진이 툭 튀어나오지 않게(이슈 #541).
    // 서버가 그린 첫 사진은 표시를 달지 않아, 화면 코드가 늦게 떠도 사진은 받는 대로 보인다
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={(img) => {
        if (img && !img.complete) img.dataset.loading = "";
      }}
      onLoad={(e) => delete e.currentTarget.dataset.loading}
      onError={(e) => delete e.currentTarget.dataset.loading}
      src={url}
      alt=""
      loading={eager ? "eager" : "lazy"}
      className={`absolute inset-0 size-full transition-opacity duration-200 data-loading:opacity-0 motion-reduce:transition-none ${fit === "cover" ? "object-cover" : "object-contain"}`}
    />
  );
}

/**
 * 영상 플레이어. 보이는 동안만 튼다. 화면을 누르면 멈추고 다시 누르면 튼다.
 * 처음엔 소리를 끈 채 튼다(브라우저가 소리 있는 자동 재생을 막는다). 동작 줄이기 설정이면 누를 때까지 틀지 않는다.
 */
function Player({
  item,
  active,
  ahead,
  muted,
  captions,
  fit,
  reducedMotion,
}: {
  item: SlideVideo;
  active: boolean;
  ahead: boolean;
  muted: boolean;
  captions: boolean;
  fit: "cover" | "contain";
  reducedMotion: boolean;
}) {
  const { highlight } = item;
  const ref = useRef<HTMLVideoElement>(null);
  // 진행 막대는 그리지 않고 바로 고친다. 재생 중 초당 4번쯤 오는 timeupdate마다 다시 그리지 않게(이슈 #518)
  const barRef = useRef<HTMLDivElement>(null);
  // 멈춰 두었으면 true(사람이 멈췄거나, 동작 줄이기 설정이거나, 브라우저가 자동 재생을 막았다). 보이는 영상이 바뀌면 처음 값으로 돌아간다
  const [held, setHeld] = useState(() => reducedMotion || prefersReducedMotion());
  const [playing, setPlaying] = useState(false);
  // 틀려는데 영상이 아직 받는 중이면 true(waiting~playing). 0.4초 넘게 이어지면(slow) 작은 받는 중 표시를 띄운다.
  // 넘길 때마다 큰 재생 아이콘이 번쩍이지 않게, 재생 아이콘은 멈춰 둔 때(held)만 띄운다(이슈 #531)
  const [waiting, setWaiting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  // 플레이어 부품 받기를 다시 시도한 횟수. 받기에 실패한 장이 다시 보이거나 눌리면 올려서 다시 받는다
  const [loadTry, setLoadTry] = useState(0);
  // HLS 플레이어 부품. 받기 전에는 대표 사진만 둔다(<video>가 없어 틀지 않는다)
  const [Hls, setHls] = useState(() => hlsVideo);
  const mediaReady = !highlight.hlsUrl || Hls != null;
  const wantPlay = active && !held;

  // 화면에서 벗어나면 멈춤 표시를 처음 값으로 돌린다(다음에 다시 보이면 저절로 튼다). 렌더 중에 맞춰 effect를 한 번 더 돌리지 않는다
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setHeld(reducedMotion || prefersReducedMotion());
    setSlow(false);
    // 부품을 받지 못한 채 앞뒤 장으로 남아 있던 장이 지금 장이 되면 다시 받는다
    if (active && failed && !mediaReady) retryLoad();
  }

  function retryLoad() {
    setFailed(false);
    setLoadTry((n) => n + 1);
  }

  function tryPlay(video: HTMLVideoElement) {
    video.play().catch((e: unknown) => {
      // 소리 없는 자동 재생까지 막힌 경우만 멈춰 둔다. 영상이 아직 준비 전이라 실패한 것은 준비되면(onLoadedData) 다시 튼다
      if (e instanceof DOMException && e.name === "NotAllowedError") setHeld(true);
    });
  }

  useEffect(() => {
    if (mediaReady) return;
    let alive = true;
    loadHlsVideo().then(
      (component) => {
        if (alive) setHls(() => component);
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [mediaReady, loadTry]);

  // 플레이어 부품이 늦게 오면(mediaReady) 그때 다시 맞춘다
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (wantPlay) tryPlay(video);
    else video.pause();
  }, [wantPlay, mediaReady]);

  // 다시 지금 장이 되면 처음부터 튼다. 벗어날 때 되감지 않는다: 넘기는 도중(새 장이 60% 보일 때) 아직 보이는 이전 영상이
  // 첫 장면으로 휙 바뀌어 끊겨 보였다(이슈 #531)
  useEffect(() => {
    const video = ref.current;
    if (active && video && video.currentTime > 0) video.currentTime = 0;
  }, [active, mediaReady]);

  useEffect(() => {
    if (!wantPlay || !waiting) return;
    const timer = setTimeout(() => setSlow(true), 400);
    return () => clearTimeout(timer);
  }, [wantPlay, waiting]);

  // MLB 영상은 영어 자막이 '기본으로 켜기'로 붙어 와서 브라우저가 저절로 띄운다. 기본은 끄고 CC 단추로 켠다(이슈 #547, 사용자 12-10).
  // 자막 트랙은 영상을 받으면서 늦게 붙고, 붙은 뒤 브라우저가 기본 트랙을 다시 켠다. 그래서 트랙이 붙거나 바뀔 때마다 맞춘다.
  // 켤 때는 첫 자막 트랙 하나만 보인다(트랙이 여럿이면 겹쳐 그려진다)
  useEffect(() => {
    const tracks = ref.current?.textTracks;
    if (!tracks) return;
    const apply = () => {
      let shown = false;
      for (const track of tracks) {
        if (track.kind !== "subtitles" && track.kind !== "captions") continue;
        const mode = captions && !shown ? "showing" : "disabled";
        if (mode === "showing") shown = true;
        if (track.mode !== mode) track.mode = mode;
      }
    };
    apply();
    tracks.addEventListener("addtrack", apply);
    tracks.addEventListener("change", apply);
    return () => {
      tracks.removeEventListener("addtrack", apply);
      tracks.removeEventListener("change", apply);
    };
  }, [captions, mediaReady]);

  // 진행 막대는 트는 동안 화면을 새로 그릴 때마다 옮긴다. timeupdate(초당 4번쯤)에만 옮기면 뚝뚝 끊겨 보였다(이슈 #531).
  // 그리지 않고 막대 모양만 바로 고친다(이슈 #518)
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const v = ref.current;
      if (v && barRef.current) barRef.current.style.transform = `scaleX(${v.duration > 0 ? v.currentTime / v.duration : 0})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // 휴대폰 세로 화면에서 가운데만 보이므로 540p까지만 올린다(경기 상세 창과 같다). Apple 기기는 기기 내장 HLS로 틀어 이 상한을 따르지 않는다(hlsPlayback).
  // 같은 값이면 같은 객체를 넘긴다. 새 객체면 플레이어가 그릴 때마다 영상 주소가 바뀐 줄 알고 설정을 다시 건다
  const source = useMemo(
    () => ({
      src: highlight.hlsUrl ?? "",
      maxAutoResolution: "540p" as const,
      preferPlayback: hlsPlayback(),
      engine: HLS_ENGINE,
    }),
    [highlight.hlsUrl],
  );

  const fitClass = fit === "cover" ? "object-cover" : "object-contain";
  const common = {
    ref,
    // 자막(MLB 영어 자막)은 영상 맨 아래에 그려져 겹친 정보 글자를 덮는다. 자막 칸을 정보 칸 높이쯤 위로 올린다(이슈 #528).
    // 아이폰 앱은 정보가 아래 탭 막대만큼 더 떠 있어 그만큼 더 올린다. hls.js 길은 자막을 기본으로 끄고(HLS_ENGINE), Apple 기기는 기기 내장 HLS가 정한다
    className: `relative size-full ${fitClass} [&::-webkit-media-text-track-container]:-translate-y-56 in-ios-app:[&::-webkit-media-text-track-container]:-translate-y-[calc(14rem+var(--app-tab-bar))]`,
    poster: highlight.imageUrl ?? undefined,
    muted,
    playsInline: true,
    loop: true,
    // 지금 영상과 바로 다음 영상은 받아 둔다. 다음 영상은 앞부분이 이미 있어 넘기자마자 이어서 튼다(이슈 #531)
    preload: active || ahead ? "auto" : "metadata",
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onWaiting: () => setWaiting(true),
    onPlaying: () => {
      setWaiting(false);
      setSlow(false);
    },
    onError: () => setFailed(true),
    onLoadedData: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (wantPlay) tryPlay(e.currentTarget);
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const v = e.currentTarget;
      if (barRef.current) barRef.current.style.transform = `scaleX(${v.duration > 0 ? v.currentTime / v.duration : 0})`;
    },
  } as const;

  return (
    <>
      {/* 대표 사진을 영상 밑에 늘 깔아 둔다. 플레이어 부품이 늦게 오거나 영상이 첫 장면을 그리기 전에도 검은 화면 대신 사진이 보인다(이슈 #541) */}
      <Poster url={highlight.imageUrl} fit={fit} eager />
      {!highlight.hlsUrl ? (
        <video {...common} src={highlight.mp4Url ?? undefined} />
      ) : (
        Hls && <Hls {...common} source={source} />
      )}
      <button
        type="button"
        aria-label={playing ? "일시 정지" : "재생"}
        onClick={() => {
          if (playing) {
            setHeld(true);
            return;
          }
          setHeld(false);
          // 부품을 받지 못했으면 다시 받는다(받으면 저절로 튼다)
          if (failed && !mediaReady) {
            retryLoad();
            return;
          }
          // 누른 순간 안에서 튼다. 아이폰 사파리는 소리를 켠 영상을 누름 처리 밖(effect)에서 틀면 막는다
          if (ref.current) tryPlay(ref.current);
        }}
        className="absolute inset-0 grid place-items-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
      >
        {held && !playing && !failed && (
          <span aria-hidden className="grid size-16 place-items-center rounded-full bg-black/50">
            <PlayIcon />
          </span>
        )}
        {slow && wantPlay && waiting && !failed && (
          <span
            aria-hidden
            className="size-10 animate-spin rounded-full border-[3px] border-white/30 border-t-white motion-reduce:animate-none"
          />
        )}
      </button>
      {failed && (
        <p role="status" className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center text-body">
          영상을 불러오지 못했어요
        </p>
      )}
      <div aria-hidden className="absolute inset-x-0 bottom-0 z-10 h-0.5 bg-white/25 in-ios-app:bottom-[var(--app-tab-bar)]">
        <div ref={barRef} className="h-full origin-left bg-white" style={{ transform: "scaleX(0)" }} />
      </div>
    </>
  );
}

function RoundButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="relative z-10 grid size-11 place-items-center rounded-full bg-black/50 text-white transition-transform duration-150 active:scale-95 aria-pressed:bg-white aria-pressed:text-neutral-900 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      {children}
    </button>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="ml-1 size-8 fill-white">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" className="fill-current" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

function SpeakerOffIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" className="fill-current" />
      <path d="m16 9 5 6M21 9l-5 6" />
    </svg>
  );
}

function CaptionsIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10.5 10.2a2 2 0 1 0 0 3.6M16.5 10.2a2 2 0 1 0 0 3.6" />
    </svg>
  );
}

function FitIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
    </svg>
  );
}
