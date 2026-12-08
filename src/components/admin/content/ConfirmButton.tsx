"use client"; // 확인 창을 열고 닫아야 해서 클라이언트 컴포넌트다.

import { useId, useRef, type ReactNode } from "react";
import LoadingDots from "@/components/LoadingDots";
import { stateActionClass } from "@/components/StateNotice";

/**
 * 되돌리기 어려운 관리자 버튼(숨기기·거론 구단 지우기·사이트 빼기). 누르면 확인 창을 띄우고 '확인'을 눌러야 onConfirm을 부른다.
 * 창은 브라우저의 모달 dialog라 Esc로 닫히고 포커스가 창 안에 머문다.
 */
export default function ConfirmButton({
  children,
  question,
  detail,
  confirmLabel,
  busy,
  disabled = false,
  onConfirm,
  className = stateActionClass,
}: {
  children: ReactNode;
  /** 창 제목("이 기사를 숨길까요?") */
  question: string;
  /** 누르면 무엇이 되는지 한 줄 */
  detail?: ReactNode;
  confirmLabel: string;
  busy: boolean;
  /** 다른 버튼이 일하는 중이라 누를 수 없음 */
  disabled?: boolean;
  onConfirm: () => void;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button type="button" aria-busy={busy} disabled={busy || disabled} onClick={() => dialogRef.current?.showModal()} className={className}>
        <LoadingDots loading={busy}>{children}</LoadingDots>
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl bg-surface p-5 text-foreground shadow-[var(--shadow-card-hover)] backdrop:bg-black/40"
      >
        <h2 id={titleId} className="text-heading">
          {question}
        </h2>
        {detail != null && <p className="mt-2 text-body text-muted">{detail}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus onClick={() => dialogRef.current?.close()} className={stateActionClass}>
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              dialogRef.current?.close();
              onConfirm();
            }}
            className={`${stateActionClass} font-semibold text-danger-fg`}
          >
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
