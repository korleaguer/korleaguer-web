import type { ReactNode } from "react";
import { formatDate, formatTime } from "@/lib/format";

/** "12월 9일(수) 01:05"(한국 시간) */
export function formatMoment(value: string): string {
  return `${formatDate(value)} ${formatTime(value)}`;
}

/** 걸린 시간: "42초", "3분 5초" */
export function formatDuration(from: string, to: string): string {
  const seconds = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  if (seconds < 60) return `${seconds}초`;
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 === 0 ? `${minutes}분` : `${minutes}분 ${seconds % 60}초`;
}

/** 확인 창 몸: 무엇이 일어나는지 + 취소·실행. 되돌리기 어려운 일이라 처음 포커스는 안전한 '취소'에 둔다(탈퇴 창과 같은 모양) */
export function ConfirmBody({
  points,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: {
  points: ReactNode[];
  confirmLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="pb-1 pt-2">
      <ul className="list-disc space-y-1 pl-5 text-reading">
        {points.map((point, index) => (
          <li key={index}>{point}</li>
        ))}
      </ul>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button type="button" autoFocus onClick={onCancel} className={secondaryButton}>
          취소
        </button>
        <button
          type="button"
          disabled={busy}
          aria-busy={busy}
          onClick={onConfirm}
          className="press h-[50px] rounded-xl bg-foreground text-button text-surface disabled:opacity-60"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

/** 회색 버튼(창 안 취소, 카드 안 실행) */
export const secondaryButton = "press h-[50px] rounded-xl bg-surface-2 text-button text-foreground hover:bg-line disabled:opacity-60";

/** 줄 오른쪽 작은 버튼(다시 받기·지우기). 보이는 높이 36px, 누르는 자리 44px */
export const rowButton =
  "press tap-target shrink-0 rounded-full bg-surface-2 px-3.5 py-2 text-label text-foreground hover:bg-line disabled:opacity-60";

/** 카드 아래 '전체 보기 ›' 줄 */
export const moreButton = "press tap-target mt-1 w-full py-2.5 text-left text-meta font-semibold text-accent-ink";

/** 못 읽은 묶음 */
export function ReadFailed({ what }: { what: string }) {
  return <p className="card px-4 py-4 text-meta text-muted">{what}을 불러오지 못했어요</p>;
}
