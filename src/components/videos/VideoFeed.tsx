"use client"; // 보이는 영상을 찾고(IntersectionObserver) 선수로 거르는 상태를 브라우저에서 다뤄서 클라이언트 컴포넌트다.

import { useEffect, useMemo, useRef, useState } from "react";
import type { VideoItem } from "@/lib/api";
import VideoSlide from "./VideoSlide";

/**
 * 영상 메뉴(이슈 #479). 세로로 한 장씩 넘기는 하이라이트 목록이다.
 * - 휴대폰: 머리글 아래를 다 쓴다. 아이폰 앱은 아래 탭 막대(--app-tab-bar)만큼 비운다.
 * - PC(1024px 이상): 가운데 세로 칸에 영상, 오른쪽에 영상 목록. 목록을 누르면 그 영상으로 넘어간다.
 * - 위 선수 알약으로 거른다. '전체'에서는 같은 영상이 두 선수 몫으로 연달아 오면 하나만 둔다.
 */
export default function VideoFeed({ videos }: { videos: VideoItem[] }) {
  const [player, setPlayer] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const reducedMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);

  const players = useMemo(() => {
    const seen = new Map<number, string>();
    for (const v of videos) if (!seen.has(v.game.playerId)) seen.set(v.game.playerId, v.game.nameKo);
    return [...seen].map(([id, nameKo]) => ({ id, nameKo }));
  }, [videos]);

  const shown = useMemo(() => {
    if (player != null) return videos.filter((v) => v.game.playerId === player);
    const seenMedia = new Set<string>();
    return videos.filter((v) => {
      const key = v.highlight.hlsUrl ?? v.highlight.mp4Url ?? "";
      if (seenMedia.has(key)) return false;
      seenMedia.add(key);
      return true;
    });
  }, [videos, player]);

  // 이 화면은 목록 칸 안에서만 스크롤한다. 문서까지 함께 스크롤되면 머리글이 밀려 올라간다
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("overflow-hidden");
    return () => root.classList.remove("overflow-hidden");
  }, []);

  // 화면의 60% 넘게 보이는 장이 지금 영상이다
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { root: list, threshold: 0.6 },
    );
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }, [shown]);

  function choose(id: number | null) {
    setPlayer(id);
    setActive(0);
    listRef.current?.scrollTo({ top: 0 });
  }

  function jump(index: number) {
    const target = listRef.current?.children[index];
    target?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 flex justify-center bg-neutral-950 in-ios-app:bottom-[var(--app-tab-bar)]">
      <h1 className="sr-only">영상</h1>
      <div className="relative h-full w-full max-w-[30rem]">
        {players.length > 1 && (
          <div
            role="group"
            aria-label="선수 고르기"
            className="absolute inset-x-0 top-0 z-20 flex gap-2 overflow-x-auto px-3 py-2 [scrollbar-width:none]"
          >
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
        <div
          ref={listRef}
          tabIndex={0}
          aria-label="영상 목록. 위아래 화살표로 넘긴다"
          className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          {shown.map((v, i) => (
            <div key={`${v.game.playerId}-${v.game.gameId}-${i}`} data-index={i} className="h-full">
              <VideoSlide
                item={v}
                active={i === active}
                near={Math.abs(i - active) <= 1}
                muted={muted}
                onToggleMute={() => setMuted((m) => !m)}
                reducedMotion={reducedMotion}
                eager={i === 0}
              />
            </div>
          ))}
        </div>
      </div>
      <nav aria-label="영상 목록" className="hidden w-80 shrink-0 overflow-y-auto border-l border-white/10 py-3 lg:block">
        <ol className="space-y-1 px-3">
          {shown.map((v, i) => (
            <li key={`${v.game.playerId}-${v.game.gameId}-${i}`}>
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
                  <span className="block text-caption text-neutral-300">{v.game.nameKo}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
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
