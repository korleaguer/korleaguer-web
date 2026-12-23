"use client"; // 보이는 영상을 찾고(IntersectionObserver) 선수로 거르는 상태를 브라우저에서 다뤄서 클라이언트 컴포넌트다.

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { preconnect, preload } from "react-dom";
import { videoShareId } from "@/lib/videoHosts";
import { readVideosSeen, unseenFirst } from "@/lib/videosSeen";
import VideoSlide, { mediaKey, type SlideVideo } from "./VideoSlide";

/**
 * 지금 장 앞뒤로 이만큼만 내용을 그린다. 나머지 장은 같은 높이 빈 칸이라 스크롤 길이·스냅·목록에서 고르기는 그대로다.
 * 모든 장(12-09 운영 179장)을 그리면 첫 화면이 1초 넘게 굳었다(이슈 #518). 넘길 때 다음 장이 늘 그려져 있게 앞뒤 둘씩 둔다
 */
const RENDER_AROUND = 2;

/** 오른쪽 목록을 두는 폭(Tailwind lg, 1024px). 이보다 좁으면 목록을 그리지 않는다(CSS로 숨기기만 하면 휴대폰에서도 영상 수만큼 줄을 그린다) */
const WIDE_QUERY = "(min-width: 64rem)";
const subscribeWide = (onChange: () => void) => {
  const media = window.matchMedia(WIDE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const getWide = () => window.matchMedia(WIDE_QUERY).matches;
// 서버는 폭을 몰라 좁은 쪽(휴대폰)으로 그린다. PC면 붙은 직후 목록을 채운다(목록 칸 자리는 처음부터 있어 영상 칸이 움직이지 않는다)
const getWideOnServer = () => false;

/**
 * 영상 메뉴(이슈 #479). 세로로 한 장씩 넘기는 하이라이트 목록이다.
 * - 휴대폰: 머리글까지 덮고 화면 전체를 영상으로 채운다(이슈 #528, 사용자 12-09 "쇼츠마냥 꽉 찼으면"). 아이폰 앱은 떠 있는
 *   아래 탭 막대 밑까지 영상을 깔고, 정보·진행 막대만 그 위로 띄운다. 앱 밖 휴대폰 브라우저는 머리글 메뉴가 가려지므로 왼쪽 위 '‹'로 나간다.
 * - PC(1024px 이상): 머리글은 두고 가운데 세로 칸에 영상, 오른쪽에 영상 목록. 목록을 누르면 그 영상으로 넘어간다.
 * - 위 선수 알약으로 거른다. '전체'에서는 같은 영상이 두 선수 몫으로 연달아 오면 하나만 둔다.
 * - 순서는 이 기기에서 안 본 영상 먼저, 그 안에서는 서버가 준 순서(장면 순, 시즌 중은 날짜 먼저)다(이슈 #642). 보는 동안에는 순서를
 *   바꾸지 않고, 선수 알약을 누르면 그때까지 본 것을 다시 뒤로 보낸다.
 * - 다른 화면에 갔다가 메뉴로 다시 들어오면 새 순서로 처음부터, 뒤로 가기로 돌아오면 떠날 때 보던 영상 그대로다. Next가 화면을 상태째
 *   숨겨 두므로 bfcacheId로 가른다(SeasonReportRows와 같다).
 * - initialPlayer면 그 선수로 거른 채로 열고, initialGame이 그 선수 영상에 있으면 그 경기 영상을 맨 앞에 둔다(이슈 #563, 주소 ?player=&game=).
 * - initialVideo(공유 번호, 주소 ?v=, 이슈 #626)면 거르지 않은 '전체'에서 그 영상을 맨 앞에 둔다. 넘기면 안 본 영상으로 이어진다.
 */
export default function VideoFeed(props: VideoFeedProps) {
  const { bfcacheId } = useRouter();
  return <Feed key={bfcacheId} {...props} />;
}

interface VideoFeedProps {
  /** 서버가 준 순서 그대로 */
  videos: SlideVideo[];
  /** 이 기기가 본 영상(lib/videosSeen, 쿠키) */
  seen: string[];
  initialPlayer?: number | null;
  initialGame?: number | null;
  initialVideo?: string | null;
}

function Feed({
  videos,
  seen,
  initialPlayer = null,
  initialGame = null,
  initialVideo = null,
}: VideoFeedProps) {
  const [player, setPlayer] = useState<number | null>(initialPlayer);
  // 보이는 순서. 주소로 고른 영상(?v= 또는 ?player=&game=)이 맨 앞이고, 나머지는 안 본 영상 먼저다
  const [ordered, setOrdered] = useState(() => {
    const picked = (v: SlideVideo) =>
      initialVideo != null
        ? videoShareId(v.highlight) === initialVideo
        : v.game.playerId === initialPlayer && v.game.gameId === initialGame;
    return [...videos.filter(picked), ...unseenFirst(videos.filter((v) => !picked(v)), seen)];
  });
  const shown = useMemo(() => {
    return player != null ? ordered.filter((v) => v.game.playerId === player) : unique(ordered);
  }, [ordered, player]);
  const [active, setActive] = useState(0);
  // 선수 알약을 누른 횟수. 누를 때마다 목록 칸을 새로 그린다. 장만 옮기면 브라우저가 보던 장을 따라 스크롤해(스크롤 스냅)
  // 방금 본 영상이 맨 뒤로 가면서 화면도 그리로 간다
  const [round, setRound] = useState(0);
  // 앱이 화면으로 돌아와 목록을 다시 받으면(router.refresh) 지금 영상까지는 그대로 두고 그 뒤만 새 목록의 안 본 영상부터 잇는다.
  // 보던 영상이 다른 영상으로 바뀌지 않는다
  const [received, setReceived] = useState(videos);
  if (received !== videos) {
    setReceived(videos);
    const kept = ordered.slice(0, ordered.indexOf(shown[active]) + 1);
    const keptKeys = new Set(kept.map(itemKey));
    setOrdered([...kept, ...unseenFirst(videos.filter((v) => !keptKeys.has(itemKey(v))), seen)]);
  }
  const [muted, setMuted] = useState(true);
  const toggleMute = useCallback(() => setMuted((m) => !m), []);
  // 영어 자막은 기본으로 끈다. 한 번 켜면 다음 영상도 켜진 채로 본다(이슈 #547)
  const [captions, setCaptions] = useState(false);
  const toggleCaptions = useCallback(() => setCaptions((c) => !c), []);
  // 첫 장면을 받은 지금 영상(mediaKey). 이 영상이 지금 장일 때만 다음 장을 미리 받는다(이슈 #551).
  // 페이지를 열자마자 첫 영상과 다음 영상이 함께 받기 시작해 회선을 나눠 쓰면, 느린 회선에서 첫 영상이 늦게 나왔다
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const wide = useSyncExternalStore(subscribeWide, getWide, getWideOnServer);
  const listRef = useRef<HTMLDivElement>(null);
  // 이전·다음 단추가 마지막으로 보낸 장. 미끄러지는 동안(지금 장이 아직 안 바뀜) 한 번 더 누르면 그 다음 장으로 간다
  const target = useRef(active);
  const router = useRouter();

  // MLB 영상·사진 서버와의 연결(DNS·TLS)을 미리 열어 둔다. 첫 영상과 넘긴 뒤 영상의 첫 조각이 그만큼 빨리 온다(이슈 #531).
  // 영상 조각은 hls.js가 다른 사이트 요청(CORS)으로 받아서 crossOrigin 연결을 연다. React가 같은 주소는 한 번만 넣는다
  const [first] = useState(() => shown.at(0)?.highlight);
  if (first) {
    const media = first.hlsUrl ?? first.mp4Url;
    if (media) preconnect(new URL(media).origin, { crossOrigin: "anonymous" });
    // 첫 사진은 페이지 머리에서 바로 받기 시작한다. 화면 코드를 읽기 전부터 받아, 검은 화면이 짧아진다(이슈 #541)
    if (first.imageUrl) preload(first.imageUrl, { as: "image", fetchPriority: "high" });
  }

  const players = useMemo(() => {
    const seen = new Map<number, string>();
    for (const v of videos) if (!seen.has(v.game.playerId)) seen.set(v.game.playerId, v.game.nameKo);
    return [...seen].map(([id, nameKo]) => ({ id, nameKo }));
  }, [videos]);

  // 선수 알약을 누르면 바로 보일 첫 사진을, 첫 영상이 받아질 틈(2초)을 둔 뒤 미리 받아 둔다.
  // 누르자마자 사진이 보이고, 검은 화면에서 사진이 늦게 튀어나오지 않는다(이슈 #541). 선수마다 한 장이라 데이터는 적다
  useEffect(() => {
    const urls = new Set<string>();
    for (const p of players) {
      const url = ordered.find((v) => v.game.playerId === p.id)?.highlight.imageUrl;
      if (url) urls.add(url);
    }
    const timer = setTimeout(() => {
      for (const url of urls) new Image().src = url;
    }, 2000);
    return () => clearTimeout(timer);
  }, [players, ordered]);

  // 이 화면은 목록 칸 안에서만 스크롤한다. 문서까지 함께 스크롤되면 머리글이 밀려 올라간다
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("overflow-hidden");
    return () => root.classList.remove("overflow-hidden");
  }, []);

  // 경기 기록 창이 열린 채 뒤로 오면 아이폰 사파리가 화면 위아래 띠(시계 줄·주소 막대)를 앞 화면의 밝은 회색으로 둔다(이슈 #644).
  // 띠 색은 화면을 덮은 칸을 보고 고르는데, 창이 끼면 새로 덮은 칸을 다시 보지 않는다. 이 칸이 없는 화면을 한 번 그린 뒤 보이면
  // 다시 고른다(iOS 27.2 실측). 첫 프레임은 이 칸을 뺀 화면이 그려지기 전에 불리므로 두 번째 프레임에 보인다.
  // PC 폭은 영상 칸이 머리글 아래에 있어 하지 않는다. style.display는 Next가 화면을 숨길 때 쓰므로 hidden 속성으로 뺀다
  const rootRef = useRef<HTMLDivElement>(null);
  const visited = useRef(false);
  useLayoutEffect(() => {
    if (visited.current && !getWide()) rootRef.current!.hidden = true;
    visited.current = true;
  }, []);
  // 앞 화면의 창은 useEffect 정리에서 닫힌다(useModalDialog). 그 뒤부터 프레임을 세려고 useEffect에서 다시 보인다
  useEffect(() => {
    const root = rootRef.current!;
    if (!root.hidden) return;
    const show = () => {
      root.hidden = false;
    };
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(show);
    });
    return () => {
      cancelAnimationFrame(frame);
      show();
    };
  }, []);

  // 휴대폰 폭에서는 영상 칸이 머리글을 덮는다. 가려진 머리글 링크로 키보드 초점이 가지 않게 그동안 머리글을 잠근다(inert)
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    if (!header || wide) return;
    header.inert = true;
    return () => {
      header.inert = false;
    };
  }, [wide]);

  // 화면의 60% 넘게 보이는 장이 지금 영상이다
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          setActive(index);
          target.current = index;
        }
      },
      { root: list, threshold: 0.6 },
    );
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }, [shown]);

  function choose(id: number | null) {
    setPlayer(id);
    setOrdered(unseenFirst(videos, readVideosSeen()));
    setActive(0);
    setRound((n) => n + 1);
    target.current = 0;
    // 거른 목록의 첫 장은 새로 그린 플레이어라 아직 받지 않았다. 같은 영상 주소여도 다시 받은 뒤에 다음 장을 받는다
    setReadyKey(null);
  }

  function step(delta: number) {
    const next = Math.min(shown.length - 1, Math.max(0, target.current + delta));
    if (next === target.current) return;
    target.current = next;
    jump(next);
  }

  function jump(index: number) {
    const target = listRef.current?.children[index];
    target?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  }

  return (
    <div ref={rootRef} className="fixed inset-0 z-50 flex justify-center bg-black lg:top-14 lg:z-30 lg:bg-neutral-950">
      <h1 className="sr-only">영상</h1>
      {/* PC는 영상 칸과 오른쪽 목록 사이에 이전·다음 단추 자리(lg:mr-24)를 비운다 */}
      <div className="relative h-full w-full max-w-[30rem] lg:mr-24">
        <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 py-2">
          <button
            type="button"
            aria-label="뒤로"
            // 이 사이트 안에서 왔고 이 탭에 돌아갈 기록이 있으면 그 화면으로, 아니면(주소로 바로 열었거나 새 탭) 홈으로 간다
            onClick={() =>
              window.history.length > 1 && document.referrer.startsWith(location.origin)
                ? router.back()
                : router.push("/")
            }
            className="grid size-11 shrink-0 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform duration-150 active:scale-95 in-app:hidden motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:hidden"
          >
            <BackIcon />
          </button>
          {players.length > 1 && (
            <div role="group" aria-label="선수 고르기" className="flex min-w-0 gap-2 overflow-x-auto [scrollbar-width:none]">
              <FilterPill pressed={player == null} onClick={() => choose(null)}>
                전체
              </FilterPill>
              {players.map((p) => (
                <FilterPill key={p.id} pressed={player === p.id} onClick={() => choose(p.id)}>
                  {p.nameKo}
                </FilterPill>
              ))}
            </div>
          )}
        </div>
        <div
          key={round}
          ref={listRef}
          tabIndex={0}
          aria-label="영상 목록. 위아래 화살표로 넘긴다"
          className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          {shown.map((v, i) => (
            <div
              key={slideKey(v)}
              data-index={i}
              className="h-full snap-start snap-always bg-black"
            >
              {Math.abs(i - active) <= RENDER_AROUND ? (
                <VideoSlide
                  item={v}
                  active={i === active}
                  near={Math.abs(i - active) <= 1}
                  ahead={i === active + 1 && shown[active] != null && readyKey === mediaKey(shown[active])}
                  onReady={setReadyKey}
                  muted={muted}
                  onToggleMute={toggleMute}
                  captions={captions}
                  onToggleCaptions={toggleCaptions}
                  reducedMotion={reducedMotion}
                  eager={i === 0}
                />
              ) : (
                // 빈 칸에도 제목만 남긴다. 화면 낭독기가 모든 영상을 훑고, 이 제목으로 옮기면 그 장으로 스크롤돼 내용이 그려진다
                <h2 className="sr-only">{`${v.game.nameKo} ${v.highlight.titleKo || v.highlight.title || ""}`.trim()}</h2>
              )}
            </div>
          ))}
        </div>
        {/* PC는 영상 칸 오른쪽에 이전·다음 단추를 둔다(유튜브 쇼츠 PC·틱톡 웹과 같은 자리, 이슈 #582). 휠·키보드·오른쪽 목록을
            모르는 사람도 넘길 수 있게. 휴대폰은 위아래로 밀어 넘기므로 두지 않는다. 첫 장이면 '이전', 마지막 장이면 '다음'을 끈다 */}
        {/* 단추에 초점이 있어도 위아래 화살표로 넘긴다(목록 칸과 같다) */}
        <div
          role="group"
          aria-label="영상 넘기기"
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(e.key === "ArrowUp" ? -1 : 1);
          }}
          className="absolute top-1/2 left-full ml-6 hidden -translate-y-1/2 flex-col gap-4 lg:flex"
        >
          <StepButton label="이전 영상" disabled={active <= 0} onClick={() => step(-1)}>
            <ArrowIcon up />
          </StepButton>
          <StepButton label="다음 영상" disabled={active >= shown.length - 1} onClick={() => step(1)}>
            <ArrowIcon />
          </StepButton>
        </div>
        {/* PC에서 단추·휠·목록으로 넘긴 영상을 화면 낭독기가 알 수 있게 지금 영상 제목을 알린다 */}
        {wide && shown[active] && (
          <p aria-live="polite" className="sr-only">
            {`${shown[active].game.nameKo} ${shown[active].highlight.titleKo || shown[active].highlight.title || ""}`.trim()}
          </p>
        )}
      </div>
      <nav aria-label="영상 목록" className="hidden w-80 shrink-0 overflow-y-auto border-l border-white/10 py-3 lg:block">
        {wide && (
          <ol className="space-y-1 px-3">
            {shown.map((v, i) => (
              <li key={slideKey(v)}>
                <button
                  type="button"
                  aria-current={i === active ? "true" : undefined}
                  onClick={() => jump(i)}
                  className="flex w-full gap-3 rounded-lg p-2 text-left text-white hover:bg-white/10 aria-[current]:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {v.highlight.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.highlight.imageUrl}
                      alt=""
                      loading="lazy"
                      className="aspect-video w-24 shrink-0 rounded bg-black object-cover"
                    />
                  ) : (
                    <span aria-hidden className="aspect-video w-24 shrink-0 rounded bg-black" />
                  )}
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-label">{v.highlight.titleKo || v.highlight.title}</span>
                    <span className="block text-caption text-neutral-300">
                      {v.game.pastYear == null ? v.game.nameKo : `${v.game.nameKo} · ${v.game.pastYear}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </nav>
    </div>
  );
}

/**
 * 그려진 장을 가리키는 값. 자리 번호를 넣지 않는다: 순서가 바뀌면 그 자리에 온 다른 영상이 앞 영상의 멈춤·실패 표시를 물려받는다.
 * 경기 번호를 넣어 같은 영상이 두 경기에 붙어 와도 겹치지 않는다
 */
function slideKey(v: SlideVideo): string {
  return `${v.game.gameId} ${itemKey(v)}`;
}

/** 목록의 영상 하나. 같은 영상이 두 선수 몫으로 오면 선수마다 따로 센다 */
function itemKey(v: SlideVideo): string {
  return `${v.game.playerId} ${mediaKey(v)}`;
}

/** '전체' 목록: 같은 영상이 두 선수 몫으로 오면(같은 경기에 함께 나온 장면) 앞의 것 하나만 둔다 */
function unique(videos: SlideVideo[]): SlideVideo[] {
  const seenMedia = new Set<string>();
  return videos.filter((v) => {
    const key = mediaKey(v);
    if (seenMedia.has(key)) return false;
    seenMedia.add(key);
    return true;
  });
}

function FilterPill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="min-h-11 shrink-0 rounded-full bg-black/55 px-4 text-button text-white backdrop-blur-sm transition-transform duration-150 active:scale-95 aria-pressed:bg-white aria-pressed:font-bold aria-pressed:text-neutral-900 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      {children}
    </button>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      // disabled 대신 aria-disabled: 마지막 장으로 넘긴 키보드 사용자의 초점이 단추에서 튕겨 나가지 않게 한다
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      className="grid size-12 place-items-center rounded-full bg-white/15 text-white transition-transform duration-150 hover:bg-white/25 active:scale-95 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-white/15 aria-disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      {children}
    </button>
  );
}

function ArrowIcon({ up = false }: { up?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 5-7 7 7 7" />
    </svg>
  );
}

/** 동작 줄이기 설정. 처음 그릴 때는 모르므로 false로 두고 곧바로 맞춘다 */
function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reduce;
}
