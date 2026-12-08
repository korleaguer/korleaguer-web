"use client"; // 확인 창을 열고 캐시 비우기 서버 함수를 불러서 클라이언트 컴포넌트다.

import { useRef, useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import { clearCachesAction } from "@/lib/actions/adminIngest";
import { callAction } from "@/lib/callAction";
import { toast } from "@/lib/toast";
import { useHistorySheet } from "@/lib/useHistorySheet";
import { ConfirmBody, secondaryButton } from "./shared";

/** 화면 응답 캐시 비우기. 비우면 다음 요청들이 DB에서 다시 만들어 잠깐 느려져서 확인 창을 거친다 */
export default function CacheClear() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { open, openSheet, close } = useHistorySheet("ingestCaches", buttonRef);
  const [busy, setBusy] = useState(false);

  async function clear() {
    setBusy(true);
    const result = await callAction(clearCachesAction);
    setBusy(false);
    if (!result.ok || !result.value) {
      toast("비우지 못했어요. 잠시 뒤 다시 해 주세요", { tone: "error" });
      return;
    }
    close();
    toast("화면 응답 캐시를 비웠어요", { tone: "success" });
  }

  return (
    <>
      <button ref={buttonRef} type="button" aria-haspopup="dialog" onClick={openSheet} className={`${secondaryButton} mt-3 w-full`}>
        화면 응답 캐시 비우기
      </button>
      {open && (
        <BottomSheet title="화면 응답 캐시를 비울까요?" onClose={close} widthClassName="sm:max-w-sm">
          <ConfirmBody
            points={["홈·선수·기록 화면의 api 응답 캐시를 모두 비워요", "한동안 첫 요청들이 DB에서 다시 만들어 느려요"]}
            confirmLabel="비우기"
            busy={busy}
            onCancel={close}
            onConfirm={clear}
          />
        </BottomSheet>
      )}
    </>
  );
}
