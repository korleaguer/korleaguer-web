"use client"; // 지우기 확인 창과 '전체 표시' 창을 열고, 지우기 서버 함수를 불러서 클라이언트 컴포넌트다.

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import { deleteMlbAskAction } from "@/lib/actions/adminIngest";
import type { MlbAskRow } from "@/lib/adminIngest";
import { MLB_ASK_SUBJECT } from "@/lib/adminIngestLabels";
import { callAction } from "@/lib/callAction";
import { formatCount } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useHistorySheet } from "@/lib/useHistorySheet";
import { ConfirmBody, formatMoment, moreButton, rowButton } from "./shared";

const SHOWN = 5;

/**
 * MLB에 이미 물었다는 표시. 표시가 있으면 수집이 같은 것을 MLB에 다시 묻지 않는다. 지우면 다음 수집이 다시 묻는다.
 * 지우기는 확인 창을 거친다. 전체 목록 창 안에서 지우면 같은 창이 확인 창으로 바뀐다(창을 겹쳐 띄우지 않는다).
 */
export default function MlbAskPanel({ asks }: { asks: MlbAskRow[] }) {
  const router = useRouter();
  const triggerRef = useRef<HTMLElement | null>(null);
  const { open, openSheet, close } = useHistorySheet("ingestMlbAsks", triggerRef);
  /** 창이 보이는 것: 전체 목록 또는 이 표시 지우기 확인 */
  const [target, setTarget] = useState<MlbAskRow | null>(null);
  const [fromList, setFromList] = useState(false);
  const [busy, setBusy] = useState(false);

  function askDelete(ask: MlbAskRow, button: HTMLElement | null, inList: boolean) {
    setTarget(ask);
    setFromList(inList);
    if (!inList) {
      triggerRef.current = button;
      openSheet();
    }
  }

  function back() {
    if (!fromList) {
      close();
      return;
    }
    // 목록으로 돌아가면 확인 창의 버튼이 사라져 포커스를 잃는다. 누른 줄의 '지우기'로 돌려준다(그 줄이 지워졌으면 창 제목 쪽에 남는다)
    const id = target?.id;
    setTarget(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`dialog[open] [data-ask-delete="${id}"]`)?.focus());
  }

  async function remove() {
    if (!target) return;
    setBusy(true);
    const result = await callAction(() => deleteMlbAskAction(target.id));
    setBusy(false);
    if (!result.ok || !result.value) {
      toast("지우지 못했어요. 잠시 뒤 다시 해 주세요", { tone: "error" });
      return;
    }
    toast("표시를 지웠어요. 다음 수집이 다시 물어요", { tone: "success" });
    back();
    router.refresh();
  }

  const folded = asks.length > SHOWN + 2;
  return (
    <div className="card px-4 py-1">
      {/* 비어도 창은 그대로 둔다. 창에서 마지막 표시를 지웠을 때 창이 주소 기록을 남긴 채 사라지지 않게 */}
      {asks.length === 0 && <p className="py-3 text-meta text-muted">표시가 없어요</p>}
      <ul className="divide-y divide-line">
        {(folded ? asks.slice(0, SHOWN) : asks).map((ask) => (
          <AskRow key={ask.id} ask={ask} onDelete={(button) => askDelete(ask, button, false)} />
        ))}
      </ul>
      {folded && (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={(e) => {
            triggerRef.current = e.currentTarget;
            setTarget(null);
            openSheet();
          }}
          className={moreButton}
        >
          전체 표시 {formatCount(asks.length)}개 ›
        </button>
      )}
      {open && (
        <BottomSheet
          title={target ? "이 표시를 지울까요?" : `MLB 물음 표시 ${formatCount(asks.length)}개`}
          onClose={close}
          side={!target}
          widthClassName={target ? "sm:max-w-sm" : undefined}
        >
          {target ? (
            <ConfirmBody
              points={[`${MLB_ASK_SUBJECT[target.subject]}${target.askKey ? ` · ${target.askKey}` : ""}`, "다음 수집 때 MLB에 다시 물어요"]}
              confirmLabel="지우기"
              busy={busy}
              onCancel={back}
              onConfirm={remove}
            />
          ) : (
            <ul className="divide-y divide-line pb-2">
              {asks.map((ask) => (
                <AskRow key={ask.id} ask={ask} onDelete={(button) => askDelete(ask, button, true)} />
              ))}
            </ul>
          )}
        </BottomSheet>
      )}
    </div>
  );
}

function AskRow({ ask, onDelete }: { ask: MlbAskRow; onDelete: (button: HTMLElement) => void }) {
  const name = MLB_ASK_SUBJECT[ask.subject];
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="break-all text-summary">
          {name}
          {ask.askKey && <span className="ml-1.5 text-caption font-normal text-muted tabular-nums">{ask.askKey}</span>}
        </p>
        <p className="mt-0.5 text-caption text-muted tabular-nums">{ask.askedAt ? formatMoment(ask.askedAt) : "시각 없음"}</p>
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        data-ask-delete={ask.id}
        aria-label={`${name}${ask.askKey ? ` ${ask.askKey}` : ""} 표시 지우기`}
        onClick={(e) => onDelete(e.currentTarget)}
        className={rowButton}
      >
        지우기
      </button>
    </li>
  );
}
