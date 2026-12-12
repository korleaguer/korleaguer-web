"use client"; // 사진을 못 받으면 이니셜 원으로 바꾸는 상태가 있어서 클라이언트 컴포넌트다.

import { useState, type CSSProperties, type ReactNode } from "react";
import { PHOTO_FRAME_CLASS, smallPhoto, STAGE_DIAMETER } from "@/lib/photo";

/** 사진 원에 놓을 사진 한 장(소속팀 하나) */
export interface Shot {
  key: string;
  /** "키움 히어로즈", 지금 팀은 "샌프란시스코"(FA·국내 복귀면 마지막 MLB 팀 "전 미네소타") */
  label: string;
  /** "2017–2023". 지금 팀은 null */
  years: string | null;
  photoUrl: string | null;
  /** 그 팀 대표 색(띠·사진이 없을 때 원) */
  color: string;
  /** 사진을 원 안에 놓는 모양(lib/photo의 PHOTO_FRAME_CLASS) */
  frame: keyof typeof PHOTO_FRAME_CLASS;
}

/**
 * 선수 페이지 머리 카드의 팀 색 띠 + 사진 원(96px). 띠 색은 globals.css의 .team-band가 정한다(다크 모드에서는 어두운 팀 색을 밝힌다).
 * 예전에는 아래 '소속팀 사진' 알약으로 과거 소속팀 사진을 넘겨 봤는데, 머리 카드가 길어 첫 화면에 흐름·기사가 들어오지 않아
 * '프로필 · 소속팀 사진 ›' 한 줄의 창(PlayerProfile)으로 옮겼다(사용자 12-13 시안 '추천대로', 이슈 #564).
 * toggle은 사진 오른쪽('내 선수' 버튼), children은 이름·기본 정보(서버가 그린다)다.
 */
export default function PhotoStage({
  nameKo,
  shot,
  toggle,
  children,
}: {
  nameKo: string;
  shot: Shot;
  toggle: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div aria-hidden className="team-band h-[68px]" style={{ "--team": shot.color } as CSSProperties} />
      <div className="-mt-11 px-4 pb-4 sm:px-5 sm:pb-5">
        {/* 자리가 모자라면(큰 글씨 등) '내 선수' 버튼이 사진 아래로 내려간다 */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <ShotCircle nameKo={nameKo} shot={shot} eager className="border-4 border-surface shadow-[0_1px_4px_rgb(0_0_0/0.14)]" />
          {toggle}
        </div>
        {children}
      </div>
    </>
  );
}

/**
 * 사진 원 하나(96px). 사진이 없거나 못 받으면 그 팀 색 바탕 이니셜. 머리 카드와 프로필 창의 소속팀 사진이 같이 쓴다.
 * 원(96px)의 2배·3배로 줄인 webp(192·288px)를 받는다. 원본은 MLB 사진 360px, 과거 소속팀 편집본 288px PNG(약 88KB)였다(전수조사 L341)
 */
export function ShotCircle({
  nameKo,
  shot,
  eager = false,
  decorative = false,
  className = "",
}: {
  nameKo: string;
  shot: Shot;
  eager?: boolean;
  /** 옆에 팀 이름·연도 글자가 있으면(프로필 창) 낭독기가 두 번 읽지 않게 대체 글을 비운다 */
  decorative?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const small = smallPhoto(shot.photoUrl, STAGE_DIAMETER);
  return (
    <span className={`relative block size-24 shrink-0 overflow-hidden rounded-full bg-avatar-bg ${className}`}>
      {!shot.photoUrl || failed ? (
        <span
          aria-hidden
          // eslint-disable-next-line no-restricted-syntax -- 사진 원 크기(96px)에 맞춘 이니셜(그림 글자)
          className="absolute inset-0 grid place-items-center text-[2.25rem] font-extrabold text-white"
          style={{ backgroundColor: shot.color }}
        >
          {nameKo.charAt(0)}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- 우리가 호스팅하는 작은 사진(/photos/…)
        <img
          src={small?.src ?? shot.photoUrl}
          srcSet={small?.srcSet}
          alt={decorative ? "" : `${nameKo} ${shot.label}${shot.years ? ` ${shot.years}` : ""} 사진`}
          width={STAGE_DIAMETER}
          height={STAGE_DIAMETER}
          loading={eager ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          className={`absolute inset-0 block size-full ${PHOTO_FRAME_CLASS[shot.frame]}`}
        />
      )}
    </span>
  );
}
