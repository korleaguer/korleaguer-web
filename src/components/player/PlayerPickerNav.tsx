"use client"; // 누른 칸에 '받는 중' 점을 보이고(뉴스 알약 칸), 고른 칸이 가로 줄 밖이면 보이는 곳으로 옮겨야 해서 클라이언트 컴포넌트다.

import { useLayoutEffect, useRef, useState } from "react";
import { useInApp } from "@/lib/app";
import { revealInRow } from "@/lib/scroll";
import PlayerAvatar from "@/components/PlayerAvatar";
import StarIcon from "@/components/StarIcon";
import Chip from "@/components/PickerChip";

export interface PickerPlayer {
  id: number;
  nameKo: string;
  photoUrl: string | null;
  teamAbbr: string | null;
  photoTeamAbbr: string | null;
  /** 내 선수(★) */
  mine: boolean;
  /** 이 기기의 마지막 방문 뒤 새 기사가 있다(사진 위 파란 점) */
  fresh: boolean;
}

/**
 * 선수 페이지 맨 위 선수 알약 줄. 뉴스 탭 선수 고르기와 같은 칸·모양이고 '전체' 칸은 없다. 휴대폰은 가로로 밀어 보고,
 * PC도 세로 목록이 아니라 한 줄이다(본문이 넓어 6명이 다 들어간다). 브라우저에서는 선수를 바꿀 때마다 기록을 쌓아 '뒤로'가 앞 선수로
 * 돌아가고, 앱 안에서는 새 화면을 쌓지 않고 이 화면에서 바꿔치기한다(PickerChip switchInApp, 뉴스 탭과 같은 동작).
 * 이 줄이 떠 있는 동안은 처음 순서를 지킨다: 이 화면에서 '내 선수에 넣기'를 누르면 서버가 다시 그려 그 선수가 맨 앞으로 오는데,
 * 그때 알약이 자리를 바꾸면 누르려던 자리에 다른 선수가 온다. 별·점은 바로 바뀐다(뉴스 탭과 같다)
 */
export default function PlayerPickerNav({ players, currentId }: { players: PickerPlayer[]; currentId: number }) {
  const listRef = useRef<HTMLUListElement>(null);
  const inApp = useInApp();
  const [firstOrder] = useState(() => players.map((p) => p.id));
  const rank = (id: number) => {
    const i = firstOrder.indexOf(id);
    return i < 0 ? firstOrder.length : i;
  };
  const ordered = [...players].sort((a, b) => rank(a.id) - rank(b.id));

  // 고른 선수가 줄 밖(오른쪽 끝)이면 가운데쯤으로 옮긴다. 세로(페이지)는 건드리지 않는다
  useLayoutEffect(() => {
    const list = listRef.current;
    const chip = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list && chip) revealInRow(list, chip, "center");
  }, [currentId]);

  return (
    <nav aria-label="선수 고르기" className="min-w-0">
      <ul
        ref={listRef}
        // 화면 양끝까지 밀어 볼 수 있게 main의 좌우 여백만큼 넓힌다(뉴스 탭과 같다). 스크롤 막대는 숨긴다
        className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto overflow-y-hidden px-3 py-[max(0.25rem,calc(22px-1.25rem))] sm:-mx-6 sm:px-6"
      >
        {ordered.map((p) => {
          const current = p.id === currentId;
          // 지금 보는 선수는 점을 두지 않는다(뉴스 탭과 같다)
          const dot = !current && p.fresh;
          return (
            <li key={p.id} className="shrink-0">
              <Chip href={`/players/${p.id}`} current={current} replace={inApp} column={false} switchInApp>
                <span className="relative inline-flex shrink-0">
                  <PlayerAvatar
                    nameKo={p.nameKo}
                    photoUrl={p.photoUrl}
                    teamAbbr={p.teamAbbr}
                    photoTeamAbbr={p.photoTeamAbbr}
                    size={24}
                    // 맨 위 줄이라 첫 화면 안이다(24px 사진 몇 장)
                    eager
                  />
                  {dot && (
                    <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-accent ring-2 ring-surface" />
                  )}
                </span>
                {/* 고른 선수는 이름도 굵게(색만으로 구분하지 않게) */}
                <span className={`bold-reserve ${current ? "font-extrabold" : ""}`} data-text={p.nameKo}>
                  {p.nameKo}
                </span>
                {p.mine && <StarIcon filled className="-ml-0.5 size-3.5 shrink-0 text-accent-ink" />}
                {(p.mine || dot) && (
                  <span className="sr-only">{[p.mine && "내 선수", dot && "새 기사 있음"].filter(Boolean).join(", ")}</span>
                )}
              </Chip>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
