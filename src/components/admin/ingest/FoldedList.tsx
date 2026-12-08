"use client"; // '전체 보기' 창을 열고 닫아서 클라이언트 컴포넌트다.

import { useRef, type ReactNode } from "react";
import BottomSheet from "@/components/BottomSheet";
import { useHistorySheet } from "@/lib/useHistorySheet";
import { moreButton } from "./shared";

/** 카드에 바로 보이는 줄 수 */
const SHOWN = 5;

/**
 * 줄 목록을 카드에 앞 몇 줄만 두고 전체는 창(PC는 옆 칸)에 두는 틀. 줄은 서버 컴포넌트가 그려 넘긴다.
 * 남은 게 1~2개면 접지 않는다(UX-DIRECTION §4).
 */
export default function FoldedList({
  stateKey,
  items,
  moreLabel,
  sheetTitle,
}: {
  stateKey: string;
  /** 카드용(짧게)과 창용(전체) 줄 */
  items: { key: string | number; short: ReactNode; full: ReactNode }[];
  moreLabel: string;
  sheetTitle: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { open, openSheet, close } = useHistorySheet(stateKey, buttonRef);
  const folded = items.length > SHOWN + 2;
  return (
    <div className="card px-4 py-1">
      <ul className="divide-y divide-line">
        {(folded ? items.slice(0, SHOWN) : items).map((item) => (
          <li key={item.key}>{item.short}</li>
        ))}
      </ul>
      {folded && (
        <button ref={buttonRef} type="button" aria-haspopup="dialog" onClick={openSheet} className={moreButton}>
          {moreLabel}
        </button>
      )}
      {open && (
        <BottomSheet title={sheetTitle} onClose={close} side>
          <ul className="divide-y divide-line pb-2">
            {items.map((item) => (
              <li key={item.key}>{item.full}</li>
            ))}
          </ul>
        </BottomSheet>
      )}
    </div>
  );
}
