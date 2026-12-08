"use client"; // 사진 다시 받기 서버 함수를 부르고 '전체 사진' 창을 열고 닫아서 클라이언트 컴포넌트다.

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import { refetchPhotoAction } from "@/lib/actions/adminIngest";
import type { AdminPhoto, RefetchResult } from "@/lib/adminIngest";
import { PHOTO_STATE } from "@/lib/adminIngestLabels";
import { callAction } from "@/lib/callAction";
import { formatCount } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useHistorySheet } from "@/lib/useHistorySheet";
import { formatMoment, moreButton, rowButton } from "./shared";

const SHOWN = 5;

const RESULT: Record<RefetchResult, { message: string; ok: boolean }> = {
  SAVED: { message: "새 사진을 받았어요", ok: true },
  UNCHANGED: { message: "원본이 그대로라 바꾸지 않았어요", ok: true },
  PLACEHOLDER: { message: "원본이 기본 그림이라 저장하지 않았어요", ok: false },
  FAILED: { message: "원본에서 받지 못했어요", ok: false },
  missing: { message: "받을 목록에 없는 사진이에요", ok: false },
  error: { message: "다시 받지 못했어요. 잠시 뒤 다시 해 주세요", ok: false },
};

/**
 * 받을 선수 사진의 저장 상태. 손볼 것(못 받음·원본 주소 바뀜)을 먼저 카드에 두고, 전체는 창(PC는 옆 칸)에 둔다.
 * '다시 받기'는 원본에서 조건 없이 다시 받아 같으면 그대로 두는 일이라 확인 창 없이 바로 한다.
 */
export default function PhotoPanel({ photos }: { photos: AdminPhoto[] }) {
  const router = useRouter();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { open, openSheet, close } = useHistorySheet("ingestPhotos", buttonRef);
  /** 받는 중인 사진들. 여러 장을 연달아 눌러도 먼저 끝난 쪽이 다른 줄의 '받는 중'을 풀지 않게 */
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(new Set());

  async function refetch(key: string) {
    setBusyKeys((keys) => new Set(keys).add(key));
    const result = await callAction(() => refetchPhotoAction(key));
    setBusyKeys((keys) => {
      const next = new Set(keys);
      next.delete(key);
      return next;
    });
    const outcome = RESULT[result.ok ? result.value : "error"];
    toast(outcome.message, { tone: outcome.ok ? "success" : "error" });
    router.refresh();
  }

  const missing = photos.filter((photo) => photo.state === "MISSING").length;
  const changed = photos.filter((photo) => photo.state === "SOURCE_CHANGED").length;
  const problems = photos.filter((photo) => photo.state !== "STORED");
  const shown = problems.slice(0, SHOWN);
  return (
    <div className="card px-4 py-3">
      <p className="text-meta tabular-nums">
        <span className={missing > 0 ? "font-semibold text-danger-fg" : undefined}>못 받음 {formatCount(missing)}</span> · 원본 주소
        바뀜 {formatCount(changed)} · 모두 {formatCount(photos.length)}장
      </p>
      {shown.length > 0 && (
        <ul className="mt-1 divide-y divide-line">
          {shown.map((photo) => (
            <PhotoRow key={photo.key} photo={photo} busy={busyKeys.has(photo.key)} onRefetch={refetch} />
          ))}
        </ul>
      )}
      {photos.length > 0 && (
        <button ref={buttonRef} type="button" aria-haspopup="dialog" onClick={openSheet} className={moreButton}>
          {problems.length > SHOWN ? `손볼 사진 ${formatCount(problems.length)}장 포함 전체 보기 ›` : "전체 사진 보기 ›"}
        </button>
      )}
      {open && (
        <BottomSheet title={`선수 사진 ${formatCount(photos.length)}장`} onClose={close} side>
          <ul className="divide-y divide-line pb-2">
            {photos.map((photo) => (
              <PhotoRow key={photo.key} photo={photo} busy={busyKeys.has(photo.key)} onRefetch={refetch} />
            ))}
          </ul>
        </BottomSheet>
      )}
    </div>
  );
}

function PhotoRow({ photo, busy, onRefetch }: { photo: AdminPhoto; busy: boolean; onRefetch: (key: string) => void }) {
  const label = photo.playerName ?? photo.key;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="break-all text-summary">
          {label}
          {photo.playerName && <span className="ml-1.5 text-caption font-normal text-muted">{photo.key}</span>}
        </p>
        <p className="mt-0.5 text-caption text-muted tabular-nums">
          <span className={photo.state === "MISSING" ? "font-semibold text-danger-fg" : undefined}>{PHOTO_STATE[photo.state]}</span>
          {photo.fetchedAt && ` · 받음 ${formatMoment(photo.fetchedAt)}`}
          {photo.checkedAt && ` · 확인 ${formatMoment(photo.checkedAt)}`}
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        aria-label={`${label} 사진 다시 받기`}
        onClick={() => onRefetch(photo.key)}
        className={rowButton}
      >
        {busy ? "받는 중" : "다시 받기"}
      </button>
    </li>
  );
}
