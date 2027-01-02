"use client"; // 영상 재생·멈춤과 진행 막대를 브라우저에서 다뤄야 해서 클라이언트 컴포넌트다.

import Link from "next/link";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GameHighlight, GameLine } from "@/lib/api";
import { HLS_ENGINE, hlsPlayback } from "@/lib/hls";
import { formatClock, formatSummary } from "@/lib/format";
import { type PreloadAmount, usePreloadAmount } from "@/lib/network";
import { shareLink } from "@/lib/shareLink";
import { videoShareId } from "@/lib/videoHosts";
import { markVideoSeen } from "@/lib/videosSeen";
import PlayerAvatar from "@/components/PlayerAvatar";
import ReelBar from "./ReelBar";
import ScoreText from "@/components/ScoreText";
import Words from "@/components/Words";

const RESULT_WORD = { W: "승", L: "패", T: "무" } as const;

/** 미리 받을 양 → 다음 영상의 preload 값 */
const PRELOAD_ATTR = { full: "auto", first: "metadata", none: "none" } as const satisfies Record<PreloadAmount, string>;
/** HTMLMediaElement.readyState: 길이를 안다 / 지금 장면이 있다 / 조금 더 앞까지 있다 */
const HAVE_METADATA = 1;
const HAVE_CURRENT_DATA = 2;
const HAVE_FUTURE_DATA = 3;

/** 영상 한 장을 가리키는 값(영상 주소). 목록이 '지금 장이 첫 장면을 받았나'를 이 값으로 맞춘다 */
export function mediaKey(item: SlideVideo): string {
  return item.highlight.hlsUrl ?? item.highlight.mp4Url ?? "";
}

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
    | "opponentKo"
    | "summary"
    | "teamScore"
    | "opponentScore"
    | "result"
  > & {
    /** 경기 날짜 "9월 19일(토)". 지난 시즌이면 연도를 붙인다 "2025년 9월 9일(화)"(이슈 #642) */
    date: string;
    /** 지난 시즌 경기면 그 연도, 이번 시즌이면 null */
    pastYear: number | null;
  };
  highlight: GameHighlight;
  /** 경기 전체 하이라이트면 true(이슈 #693). 영상 목록에 없는 영상이라 본 것으로 남기지 않고, 공유는 경기 주소로 한다 */
  recap?: boolean;
  /** 이 장이 차례로 이어 트는 영상들(첫째가 이 장의 영상). 없으면 이 영상 하나를 되풀이한다 */
  reel?: SlideVideo[];
}

/** 이만큼(초) 튼 영상을 본 것으로 남긴다(이슈 #642). 휙 넘긴 영상은 다음에 다시 앞에 나온다 */
const SEEN_AFTER_SEC = 3;

type HlsVideo = typeof import("@videojs/react/media/hlsjs-video").HlsJsVideo;
type HlsMedia = import("@videojs/react/media/hlsjs-video").HlsJsAdapter;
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
  /**
   * 바로 다음 영상이고 지금 영상이 첫 장면을 받았으면 true: 회선에 따라 미리 받아 둬서 넘기자마자 튼다(이슈 #531·#551).
   * 지금 영상이 받기 전에는 false라 둘이 회선을 나눠 쓰지 않는다
   */
  ahead: boolean;
  /** 지금 영상이 첫 장면을 받았거나 받지 못하고 끝났을 때 그 영상 주소(mediaKey)로 부른다. 그때부터 다음 영상을 받는다 */
  onReady: (key: string) => void;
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
  onReady,
  muted,
  onToggleMute,
  captions,
  onToggleCaptions,
  reducedMotion,
  eager,
}: Props) {
  // 이어 보는 장이면 지금 트는 영상(이슈 #693). 다시 지금 장이 되면 첫 영상부터다
  const [part, setPart] = useState(0);
  // 영상을 고른 횟수. 지금 트는 영상을 다시 골라도(구간 줄) 처음부터 틀게 한다
  const [turn, setTurn] = useState(0);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (active) setPart(0);
  }
  const reel = item.reel;
  const current = reel?.[part] ?? item;
  const goTo = (next: number) => {
    setPart(next);
    setTurn((n) => n + 1);
  };
  const progressRef = useRef<HTMLSpanElement>(null);
  // 재생 중 초당 4번쯤 불리므로 다시 그리지 않고 막대만 고친다(Player의 paint와 같다)
  const paintReel = (ratio: number) => {
    if (progressRef.current) progressRef.current.style.transform = `scaleX(${ratio})`;
  };
  const { game, highlight } = current;
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  // 진행 막대를 끄는 동안 true. 그동안 겹친 정보를 숨겨 영상과 시간만 보이게 한다(유튜브 쇼츠·틱톡과 같다, 이슈 #581)
  const [seeking, setSeeking] = useState(false);
  const title = highlight.titleKo || highlight.title || "";
  const result = game.result ? RESULT_WORD[game.result] : null;
  const opponent = game.opponentKo ? `vs ${game.opponentKo}` : null;

  return (
    <article
      aria-label={title.includes(game.nameKo) ? title : `${game.nameKo} ${title}`.trim()}
      className="relative h-full overflow-hidden bg-black text-white"
    >
      {near ? (
        <Player
          item={current}
          feedKey={mediaKey(item)}
          onProgress={reel ? paintReel : undefined}
          turn={turn}
          onEnded={reel ? () => goTo((part + 1) % reel.length) : undefined}
          // 받지 못한 영상은 건너뛴다. 마지막 영상이면 안내를 남긴다(처음으로 돌리면 모두 받지 못할 때 끝없이 돈다)
          onFailed={reel && part < reel.length - 1 ? () => setPart(part + 1) : undefined}
          active={active}
          ahead={ahead}
          onReady={onReady}
          muted={muted}
          captions={captions}
          fit={fit}
          reducedMotion={reducedMotion}
          onSeekingChange={setSeeking}
        />
      ) : (
        <Poster url={highlight.imageUrl} fit={fit} eager={eager} />
      )}
      {reel && <ReelBar parts={reel} part={part} progressRef={progressRef} onPick={goTo} />}
      {/* 정보는 영상 아래쪽 위에 겹친다. 글자 뒤(위로 흐려지는 4rem을 뺀 곳)는 늘 80% 넘게 어둡게 깔아
          흰 장면 위에서도 흐린 글자(neutral-300)까지 대비 4.5:1을 지킨다.
          누르면 뒤 영상이 멈추고 틀리도록 겹친 칸은 누름을 흘려보내고, 링크와 버튼만 받는다.
          아이폰 앱은 영상이 아래 탭 막대 밑까지 깔리므로 그만큼(--app-tab-bar) 띄운다.
          맨 아래 44px(pb-11)은 진행 막대를 누르는 자리라 비운다. 정보 칸 링크·버튼이 막대 누름 영역과 겹치지 않게 한다(이슈 #581) */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.9),rgb(0_0_0/0.8)_calc(100%-4rem),transparent)] pt-16 pb-11 transition-[opacity,visibility] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] in-ios-app:pb-[calc(var(--app-tab-bar)+2.75rem)] motion-reduce:transition-none ${seeking ? "invisible opacity-0" : ""}`}
      >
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
                <p className="text-meta text-neutral-300">{[game.date, opponent].filter(Boolean).join(" · ")}</p>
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
            <p className="flex min-h-11 flex-wrap items-center gap-x-1 text-meta text-neutral-300">
              {highlight.durationSec != null && <span>{`${formatClock(highlight.durationSec)} ·`}</span>}
              <span>{game.pastYear == null ? "MLB 영상 ·" : "MLB 영상"}</span>
              {/* 선수 페이지에는 이번 시즌 경기만 있어 지난 시즌 영상에는 링크를 두지 않는다 */}
              {game.pastYear == null && (
                <Link
                  href={`/players/${game.playerId}?game=${game.gameId}`}
                  className="pointer-events-auto inline-flex min-h-11 items-center font-semibold text-blue-300 hover:underline"
                >
                  경기 기록 ›
                </Link>
              )}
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
            {/* 이 영상의 주소(?v=공유 번호, 이슈 #626)를 공유한다. 받은 사람은 이 영상부터 본다(쇼츠·릴스처럼 단추 줄 맨 아래).
                휴대폰은 기기 공유 창, PC는 링크 복사, 앱은 앱 공유 창(shareLink) */}
            <RoundButton
              label="이 영상 공유하기"
              onClick={() =>
                shareLink(
                  `${location.origin}/videos?${current.recap ? `player=${game.playerId}&game=${game.gameId}` : `v=${videoShareId(highlight)}`}`,
                  title.includes(game.nameKo) ? title : [game.nameKo, title].filter(Boolean).join(" · "),
                )
              }
            >
              <ShareIcon />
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

/** 슬라이더 값 읽기: "전체 30초 중 12초" */
function positionText(now: number, total: number): string {
  return `전체 ${total}초 중 ${now}초`;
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
  feedKey,
  onProgress,
  turn,
  onEnded,
  onFailed,
  active,
  ahead,
  onReady,
  muted,
  captions,
  fit,
  reducedMotion,
  onSeekingChange,
}: {
  /** 지금 트는 영상. 이어 보는 장이면 차례가 될 때마다 바뀐다(같은 <video>에서 주소만 바꾼다. 새 <video>면 아이폰이 소리 켠 영상을 저절로 틀지 못하게 막는다) */
  item: SlideVideo;
  /** 목록이 이 장을 가리키는 값(onReady로 돌려준다) */
  feedKey: string;
  /** 재생 위치(0~1)가 바뀔 때마다 부른다. 이어 보는 장의 위쪽 구간 줄이 쓴다 */
  onProgress?: (ratio: number) => void;
  /** 이어 보는 장에서 영상을 고른 횟수. 바뀌면 같은 영상이어도 처음부터 튼다. 받지 못해 건너뛸 때는 그대로다 */
  turn: number;
  /** 있으면 되풀이하지 않고 끝날 때 부른다. 진행 막대를 끄는 중에 끝나면 놓을 때까지 기다린다 */
  onEnded?: () => void;
  /** 영상을 받지 못했을 때 부른다. 없으면 안내만 보인다 */
  onFailed?: () => void;
  active: boolean;
  ahead: boolean;
  onReady: (key: string) => void;
  muted: boolean;
  captions: boolean;
  fit: "cover" | "contain";
  reducedMotion: boolean;
  /** 진행 막대를 끄기 시작하면 true, 놓으면 false로 부른다 */
  onSeekingChange: (seeking: boolean) => void;
}) {
  const { highlight } = item;
  const key = mediaKey(item);
  const ref = useRef<HTMLVideoElement>(null);
  const amount = usePreloadAmount();
  // 미리 받기를 이미 시작했으면 true(아이폰 기기 내장 HLS). 다시 load()를 부르면 받아 둔 것을 버리고 처음부터 받는다
  const primed = useRef(false);
  // 다음 장을 잠깐 틀고 멈추는 동안(아이폰 첫 조각만 받기) 지금 장이 되면 멈추지 않는다. 소리도 이 값으로 되돌린다
  const activeRef = useRef(active);
  const mutedRef = useRef(muted);
  useEffect(() => {
    activeRef.current = active;
    mutedRef.current = muted;
  });
  // 진행 막대는 그리지 않고 바로 고친다. 재생 중 초당 4번쯤 오는 timeupdate마다 다시 그리지 않게(이슈 #518).
  // 막대(bar)·동그라미(thumb)·슬라이더 값(aria-valuenow)·끄는 동안 보이는 시간(time)을 paint 하나로 함께 고친다
  const barRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLParagraphElement>(null);
  // 막대를 끄는 중이면 그 비율(0~1). 끄는 동안은 재생 위치가 막대를 덮어쓰지 않고, 놓을 때 이 위치로 옮긴다(이슈 #581)
  const seekRatio = useRef<number | null>(null);
  // 막대를 누른 손가락(또는 마우스). 손가락은 좌우로 움직인 뒤에야 끌기를 시작한다: 위아래로 밀어 넘길 때 정보가 숨었다 돌아오며 깜박이지 않게
  const press = useRef<{ id: number; x: number; y: number } | null>(null);
  const [seeking, setSeeking] = useState(false);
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
  // 다른 화면에 갔다가 돌아온 횟수. hls.js 플레이어는 이 값이 바뀌면 새로 만든다
  const [visit, setVisit] = useState(0);
  // 다른 화면으로 가서 숨어 있으면 true
  const hidden = useRef(false);
  // 지금 <video>를 가리키는 값. 플레이어가 늦게 오거나 새로 만들어지면 바뀌어, 영상을 다루는 effect들이 새 <video>에 맞춘다
  const media = mediaReady ? visit : null;
  // 지금 장이 된 뒤 실제로 튼 시간(초)과 마지막 재생 위치. 다시 그리지 않게 ref에 둔다
  const watched = useRef({ sec: 0, at: 0 });
  const wantPlay = active && !held;
  // 트는 중이거나 틀려고 받는 중이면 true. 이때 누르면 멈춘다
  const running = playing || (wantPlay && waiting);

  // 화면에서 벗어나면 멈춤 표시를 처음 값으로 돌린다(다음에 다시 보이면 저절로 튼다). 렌더 중에 맞춰 effect를 한 번 더 돌리지 않는다
  const [was, setWas] = useState({ active, key, turn });
  if (was.active !== active || was.key !== key || was.turn !== turn) {
    setWas({ active, key, turn });
    if (!active) setHeld(reducedMotion || prefersReducedMotion());
    // 이어 보는 장의 다음 영상이면 튼다(멈춰 두고 구간 줄을 눌렀을 때도). 앞 영상을 받지 못한 표시도 물려받지 않는다.
    // 받지 못해 건너뛴 것(turn이 그대로)이면 멈춰 둔 대로 둔다: 동작 줄이기 설정에서 누르기 전에 틀지 않는다
    else if (was.active && was.turn !== turn) setHeld(false);
    if (was.key !== key) setFailed(false);
    setSlow(false);
    // 부품을 받지 못한 채 앞뒤 장으로 남아 있던 장이 지금 장이 되면 다시 받는다
    // 영상을 받지 못한 장도 다시 지금 장이 되거나 같은 영상을 다시 고르면 다시 받는다. 다음 영상으로 넘어갔으면(key) 주소가 바뀌어 저절로 받는다
    if (active && failed && (!mediaReady || was.key === key)) retryLoad();
  }

  /** 영상을 받지 못했을 때. 미리 받던 장이면 건너뛰지 않고, 지금 장이 될 때 다시 받는다 */
  function fail() {
    if (active && onFailed) onFailed();
    else setFailed(true);
  }

  /** 영상 길이(초). 영상이 길이를 받기 전에는 서버가 준 길이를 쓴다(보이는 값만. 옮기기는 canSeek로 막는다) */
  function totalSec(): number {
    const d = ref.current?.duration;
    return d != null && Number.isFinite(d) && d > 0 ? d : (highlight.durationSec ?? 0);
  }

  /** 영상이 길이를 받았으면 true. 그 전에 currentTime을 바꾸면 무시되고 막대만 튀었다 돌아온다 */
  function canSeek(): boolean {
    const v = ref.current;
    return v != null && v.readyState >= HAVE_METADATA && Number.isFinite(v.duration) && v.duration > 0;
  }

  /**
   * 막대·동그라미·끄는 동안 시간을 고친다. aria가 true면 슬라이더 값도 고친다.
   * 재생 중에는 슬라이더에 초점이 없을 때만 값을 고친다. 초점이 있으면 화면 낭독기가 값을 매초 읽어서다
   */
  function paint(ratio: number, aria = true) {
    const r = Math.min(1, Math.max(0, ratio));
    if (barRef.current) barRef.current.style.transform = `scaleX(${r})`;
    onProgress?.(r);
    // 동그라미(14px)가 0%·100%에서 화면 밖으로 반쯤 잘리지 않게 양 끝 7px 안쪽에서 움직인다
    if (thumbRef.current) thumbRef.current.style.left = `calc(7px + ${r} * (100% - 14px))`;
    const total = totalSec();
    if (total <= 0) return;
    const now = Math.floor(r * total);
    const max = Math.round(total);
    const time = `${formatClock(now)} / ${formatClock(max)}`;
    if (timeRef.current && timeRef.current.textContent !== time) timeRef.current.textContent = time;
    const slider = sliderRef.current;
    if (!aria || !slider) return;
    // 값이 바뀔 때(초마다)만 고친다
    if (slider.getAttribute("aria-valuenow") !== String(now) || slider.getAttribute("aria-valuemax") !== String(max)) {
      slider.setAttribute("aria-valuenow", String(now));
      slider.setAttribute("aria-valuemax", String(max));
      slider.setAttribute("aria-valuetext", positionText(now, max));
    }
  }

  function paintFromVideo(v: HTMLVideoElement) {
    if (seekRatio.current != null) return;
    const total = totalSec();
    paint(total > 0 ? v.currentTime / total : 0, document.activeElement !== sliderRef.current);
  }

  /**
   * 튼 시간을 더해 SEEN_AFTER_SEC가 되면 본 것으로 남긴다. 멈춰 둔 동안, 받는 동안, 화면이 숨은 동안(다른 탭, 앱을 내림)은 세지 않는다.
   * 막대로 옮기거나 되풀이로 처음에 돌아가 위치가 크게 뛰면 그만큼은 더하지 않는다
   */
  function countWatched(v: HTMLVideoElement) {
    const w = watched.current;
    const step = v.currentTime - w.at;
    w.at = v.currentTime;
    if (!active || document.visibilityState !== "visible" || step <= 0 || step > 1) return;
    const before = w.sec;
    w.sec += step;
    if (before < SEEN_AFTER_SEC && w.sec >= SEEN_AFTER_SEC && !item.recap) markVideoSeen(highlight);
  }

  /** 그 초로 옮긴다. 끝(duration)까지 가면 되풀이(loop)로 곧장 처음이 되므로 마지막 1초 앞까지만 간다 */
  function seekTo(sec: number) {
    const v = ref.current;
    if (!v || !canSeek()) return;
    const total = v.duration;
    const t = Math.min(Math.max(0, total - 1), Math.max(0, sec));
    v.currentTime = t;
    paint(t / total);
  }

  function ratioAt(clientX: number): number {
    const rect = trackRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
  }

  function startSeek(ratio: number) {
    seekRatio.current = ratio;
    paint(ratio);
    setSeeking(true);
    onSeekingChange(true);
  }

  function endSeek(commit: boolean) {
    press.current = null;
    const ratio = seekRatio.current;
    const video = ref.current;
    // 막대를 잡고 있는 사이 끝난 영상(이어 보는 장). 옮겼으면 거기서 다시 틀고, 옮기지 않았으면 다음 영상으로 간다
    const ended = onEnded != null && video != null && video.ended;
    if (ratio != null) {
      seekRatio.current = null;
      setSeeking(false);
      onSeekingChange(false);
      if (commit && video) seekTo(ratio * video.duration);
      else if (video) paintFromVideo(video);
    }
    if (!ended) return;
    if (ratio == null || !commit) onEnded();
    else if (wantPlay) tryPlay(video);
  }

  /** 받지 못한 것을 다시 받는다. 부품이 없으면 부품을, 있으면 플레이어를 새로 만들어 영상을 */
  function retryLoad() {
    setFailed(false);
    setPlaying(false);
    if (mediaReady) setVisit((n) => n + 1);
    else setLoadTry((n) => n + 1);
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

  // Next는 다른 화면으로 가도 이 화면을 지우지 않고 숨겨 두었다가(display: none) 뒤로 가기로 돌아오면 다시 보인다.
  // hls.js 플레이어는 숨을 때 스스로 없어지고 돌아와도 영상을 다시 붙이지 않아, 새로 만든다.
  // 기기 내장 HLS는 영상이 그대로 남아 새로 만들지 않는다(새 <video>면 아이폰이 소리 켠 영상을 저절로 틀지 못하게 막는다)
  // 주소가 아니라 HLS인지만 본다: 이어 보는 장이 다음 영상으로 넘어갈 때는 같은 <video>를 쓴다
  const isHls = highlight.hlsUrl != null;
  useLayoutEffect(() => {
    if (hidden.current && isHls && hlsPlayback() !== "native") {
      setVisit((n) => n + 1);
      setFailed(false);
    }
    hidden.current = false;
    return () => {
      hidden.current = true;
    };
  }, [isHls]);

  // 플레이어가 늦게 오거나 새로 만들어지면(media) 그때 다시 맞춘다
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (wantPlay) tryPlay(video);
    else video.pause();
  }, [wantPlay, media, key, turn]);

  // HLS 부품은 받지 못한 것을 <video>의 error로 알리지 않고 부품 객체로만 알린다(아이폰의 내장 HLS 길도 같다). 그래서 onError가 아니라 여기서 듣는다
  const hlsMedia = useRef<HlsMedia>(null);
  const failRef = useRef(fail);
  useEffect(() => {
    failRef.current = fail;
  });
  useEffect(() => {
    const hls = hlsMedia.current;
    if (!hls) return;
    const onError = () => failRef.current();
    hls.addEventListener("error", onError);
    return () => hls.removeEventListener("error", onError);
  }, [media]);

  // 다른 화면으로 가면 멈춘다. 사파리는 숨긴 영상을 계속 튼다. 돌아오면 위 effect가 다시 돌아 튼다
  useLayoutEffect(() => {
    const video = ref.current;
    return () => video?.pause();
  }, [media]);

  // 다시 지금 장이 되면 처음부터 튼다. 벗어날 때 되감지 않는다: 넘기는 도중(새 장이 60% 보일 때) 아직 보이는 이전 영상이
  // 첫 장면으로 휙 바뀌어 끊겨 보였다(이슈 #531). 이어 보는 장이 다음 영상으로 넘어갈 때도(key) 튼 시간을 새로 센다
  useEffect(() => {
    const video = ref.current;
    watched.current = { sec: 0, at: 0 };
    if (active && video && video.currentTime > 0) video.currentTime = 0;
  }, [active, media, key, turn]);

  // 지금 장이 첫 장면을 받으면 목록에 알린다. 그때부터 다음 장을 받기 시작해, 첫 영상과 다음 영상이 회선을 나눠 쓰지 않는다.
  // 미리 받아 둔 장이 지금 장이 되면 첫 장면이 이미 있어 바로 알린다. 받지 못한 장(failed)도 알려 다음 장이 기다리지만 않게 한다
  useEffect(() => {
    if (!active) return;
    if (failed || (ref.current?.readyState ?? 0) >= HAVE_CURRENT_DATA) onReady(feedKey);
  }, [active, failed, media, feedKey, onReady]);

  // 아이폰·아이패드·맥 사파리(기기 내장 HLS)는 preload="auto"를 따르지 않아, 틀기 전에는 영상 길이만 받는다(이슈 #551, 시뮬레이터 iOS 18.7에서 확인).
  // 그래서 다음 장이 되면 직접 받기를 시작한다. 끝까지면 load()를 다시 부르고(틀지 않아도 끝까지 받는다),
  // 첫 조각만이면 소리 없이 잠깐 틀었다 멈춘다(멈추면 더 받지 않는다). hls.js 길은 preload 값만으로 받는 양이 정해진다
  useEffect(() => {
    const video = ref.current;
    if (!video || !ahead || active || amount === "none" || primed.current || hlsPlayback() !== "native") return;
    primed.current = true;
    if (video.readyState >= HAVE_FUTURE_DATA) return;
    if (amount === "full") {
      video.load();
      return;
    }
    video.muted = true;
    video
      .play()
      .then(() => {
        if (!activeRef.current) {
          video.pause();
          video.currentTime = 0;
        }
      })
      .catch(() => {
        // 저전력 모드 등으로 막히면 미리 받지 않는다. 넘기면 그때 받는다
      })
      .finally(() => {
        video.muted = mutedRef.current;
      });
  }, [ahead, active, amount, media]);

  // 끄는 도중 플레이어가 사라지면(대표 사진으로 바뀜) 숨겨 둔 정보 칸을 되살린다
  useEffect(() => () => onSeekingChange(false), [onSeekingChange]);

  useEffect(() => {
    if (!wantPlay || !waiting) return;
    const timer = setTimeout(() => setSlow(true), 400);
    return () => clearTimeout(timer);
    // 받는 중에 다음 영상으로 바뀌거나(key) 같은 영상을 다시 고르면(turn) 위에서 표시를 끄므로 다시 잰다
  }, [wantPlay, waiting, key, turn]);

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
  }, [captions, media]);

  // 진행 막대는 트는 동안 화면을 새로 그릴 때마다 옮긴다. timeupdate(초당 4번쯤)에만 옮기면 뚝뚝 끊겨 보였다(이슈 #531).
  // 그리지 않고 막대 모양만 바로 고친다(이슈 #518)
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      if (ref.current) paintFromVideo(ref.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // paintFromVideo는 ref만 읽어 매번 새 함수여도 같은 일을 한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // 자막(MLB 영어 자막)은 영상 맨 아래에 그려져 겹친 정보 글자를 덮는다. 자막 칸을 정보 칸 높이쯤 위로 올린다(이슈 #528). 정보 칸이 막대 누름 자리만큼 올라가 함께 올렸다(이슈 #581).
    // 아이폰 앱은 정보가 아래 탭 막대만큼 더 떠 있어 그만큼 더 올린다. hls.js 길은 자막을 기본으로 끄고(HLS_ENGINE), Apple 기기는 기기 내장 HLS가 정한다
    className: `relative size-full ${fitClass} [&::-webkit-media-text-track-container]:-translate-y-62 in-ios-app:[&::-webkit-media-text-track-container]:-translate-y-[calc(16rem+var(--app-tab-bar))]`,
    poster: highlight.imageUrl ?? undefined,
    muted,
    playsInline: true,
    loop: !onEnded,
    onEnded: () => {
      if (press.current == null && seekRatio.current == null) onEnded?.();
    },
    // 지금 영상은 끝까지 받는다. 다음 영상은 지금 영상이 첫 장면을 받은 뒤(ahead) 회선에 따라 받는다(이슈 #531·#551):
    // 끝까지 "auto", 첫 조각만 "metadata"(hls.js는 1초 분량을 채우려 첫 조각을 받는다), 받지 않음 "none". 나머지 장은 받지 않는다
    preload: active ? "auto" : ahead ? PRELOAD_ATTR[amount] : "none",
    onPlay: () => setPlaying(true),
    onPause: () => {
      setPlaying(false);
      setWaiting(false);
    },
    // 이어 보는 장이 다음 영상으로 바뀌면 브라우저는 영상을 멈추고도 pause를 알리지 않는다. 그때 오는 emptied로 '받는 중'으로 맞춘다
    onEmptied: () => {
      setPlaying(false);
      setWaiting(true);
    },
    onWaiting: () => setWaiting(true),
    onPlaying: () => {
      setWaiting(false);
      setSlow(false);
    },
    onLoadedData: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (active) onReady(feedKey);
      // 받는 도중 다른 화면으로 갔으면 틀지 않는다(기기 내장 HLS는 숨어도 계속 받는다)
      if (wantPlay && !hidden.current) tryPlay(e.currentTarget);
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      countWatched(e.currentTarget);
      paintFromVideo(e.currentTarget);
    },
  } as const;

  return (
    <>
      {/* 대표 사진을 영상 밑에 늘 깔아 둔다. 플레이어 부품이 늦게 오거나 영상이 첫 장면을 그리기 전에도 검은 화면 대신 사진이 보인다(이슈 #541) */}
      <Poster url={highlight.imageUrl} fit={fit} eager />
      {!highlight.hlsUrl ? (
        <video key={visit} {...common} onError={fail} src={highlight.mp4Url ?? undefined} />
      ) : (
        Hls && <Hls key={visit} {...common} mediaRef={hlsMedia} source={source} />
      )}
      <button
        type="button"
        aria-label={failed ? "다시 불러오기" : running ? "일시 정지" : "재생"}
        onClick={() => {
          // 부품이나 영상을 받지 못했으면 다시 받는다(받으면 저절로 튼다). 받지 못해도 브라우저는 재생 중으로 알려 먼저 본다
          if (failed) {
            setHeld(false);
            retryLoad();
            return;
          }
          if (running) {
            setHeld(true);
            return;
          }
          setHeld(false);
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
        <p role="status" className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center text-body">
          영상을 불러오지 못했어요
        </p>
      )}
      {/* 끄는 동안 지금 가리키는 시간을 크게 보인다(유튜브 쇼츠·틱톡과 같다). 낭독기는 슬라이더 값으로 듣는다 */}
      <p
        ref={timeRef}
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 bottom-20 z-10 text-center text-stat-hero [text-shadow:0_1px_6px_rgb(0_0_0/0.8)] in-ios-app:bottom-[calc(var(--app-tab-bar)+5rem)] ${seeking ? "" : "hidden"}`}
      />
      {/* 진행 막대(이슈 #581). 보이는 막대는 2px로 얇고, 누르는 자리는 아래 44px 전체다. 누르거나 좌우로 끌면 막대가 굵어지고
          동그라미가 생기며 놓은 곳으로 옮긴다(유튜브 쇼츠·틱톡과 같다). PC는 마우스를 올려도 굵어진다.
          굵어질 때는 동그라미가 화면 아래로 잘리지 않게 막대를 4px 올린다.
          touch-action: pan-y라 이 자리에서 위아래로 밀면 브라우저가 목록 넘기기로 가져가고(pointercancel → 옮기지 않음),
          좌우로 끌 때만 막대를 옮긴다. 톡 누르면 그 자리로 옮긴다. 키보드는 좌우 화살표 5초, Home·End. 위아래 화살표는 목록 넘기기에 남긴다 */}
      <div
        ref={sliderRef}
        role="slider"
        tabIndex={0}
        aria-label="재생 위치"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={highlight.durationSec ?? 0}
        aria-valuenow={0}
        aria-valuetext={positionText(0, highlight.durationSec ?? 0)}
        data-seeking={seeking || undefined}
        onPointerDown={(e) => {
          if (e.button !== 0 || press.current || !canSeek()) return;
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          // 마우스는 위아래 밀기가 없어 누르자마자 끈다
          if (e.pointerType === "mouse") {
            e.currentTarget.setPointerCapture(e.pointerId);
            startSeek(ratioAt(e.clientX));
          }
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          if (seekRatio.current == null) {
            // 손가락은 좌우로 6px 넘게, 위아래보다 더 움직였을 때 끌기를 시작한다
            const dx = Math.abs(e.clientX - p.x);
            if (dx < 6 || dx < Math.abs(e.clientY - p.y)) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            startSeek(ratioAt(e.clientX));
            return;
          }
          seekRatio.current = ratioAt(e.clientX);
          paint(seekRatio.current);
        }}
        onPointerUp={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          // 끌지 않고 톡 누르고 뗐으면 그 자리로 바로 옮긴다
          seekRatio.current ??= ratioAt(e.clientX);
          endSeek(true);
        }}
        onPointerCancel={(e) => {
          if (press.current?.id === e.pointerId) endSeek(false);
        }}
        onLostPointerCapture={(e) => {
          if (press.current?.id === e.pointerId) endSeek(false);
        }}
        onKeyDown={(e) => {
          const v = ref.current;
          if (!v || !canSeek()) return;
          const step = { ArrowLeft: -5, ArrowRight: 5 }[e.key as "ArrowLeft" | "ArrowRight"];
          if (step != null) seekTo(v.currentTime + step);
          else if (e.key === "Home") seekTo(0);
          else if (e.key === "End") seekTo(v.duration);
          else return;
          e.preventDefault();
        }}
        className="group absolute inset-x-0 bottom-0 z-10 flex h-11 cursor-pointer touch-pan-y items-end hover:pb-1 focus-visible:pb-1 data-seeking:pb-1 in-ios-app:bottom-[var(--app-tab-bar)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        <div
          ref={trackRef}
          className="relative h-0.5 w-full bg-white/25 transition-[height] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:h-1.5 group-focus-visible:h-1.5 group-data-seeking:h-1.5 motion-reduce:transition-none"
        >
          <div ref={barRef} className="h-full origin-left bg-white" style={{ transform: "scaleX(0)" }} />
          <div
            ref={thumbRef}
            className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full bg-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-seeking:opacity-100"
            style={{ left: "7px" }}
          />
        </div>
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

/** 공유 그림: 기사·선수 페이지 공유 단추와 같은 '위 화살표가 나오는 상자' */
function ShareIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 14V3.5" />
      <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
      <path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5" />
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
