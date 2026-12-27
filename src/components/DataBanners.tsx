import type { ReactNode } from "react";
import type { DataMode } from "@/lib/api";

interface Props {
  dataMode: DataMode;
  statsAvailable: boolean;
}

/** 화면 맨 위 띠. 샘플 데이터이거나 선수 기록을 못 받는 상태를 알린다. */
export default function DataBanners({ dataMode, statsAvailable }: Props) {
  if (dataMode !== "sample" && statsAvailable) return null;

  return (
    <div className="space-y-2">
      {dataMode === "sample" && (
        <Banner mark="샘플" title="샘플 데이터 — 실제 기록이 아니에요">
          테스트용으로 실행 중이라 지어낸 숫자를 보여 주고 있어요.
        </Banner>
      )}
      {!statsAvailable && (
        <Banner mark="안내" title="선수 기록을 아직 받지 못했어요">
          MLB에서 기록을 받는 중이거나 잠시 받지 못했어요. 경기 일정과 결과는 그대로 볼 수 있어요.
        </Banner>
      )}
    </div>
  );
}

// 호박색 카드. 앞의 알약은 제목이 같은 말을 하므로 화면 낭독기는 건너뛴다.
// 글 칸 기본 폭 11rem: 큰 글씨에서 알약 옆에 이만큼도 안 남으면 글 칸을 알약 아래 줄로 내려 띠 폭을 다 쓴다.
// 앱 2배에서 알약 옆 글 칸이 157px뿐이라 제목이 세 줄로 갈렸다. 1배는 그대로 한 줄이다
function Banner({
  mark,
  title,
  children,
}: {
  mark: string;
  title: string;
  /** 설명 한 줄. 없으면 제목만 */
  children?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-2xl bg-notice-bg px-4 py-3 text-notice-fg"
    >
      <span
        aria-hidden
        className="mt-px shrink-0 rounded-full bg-notice-mark px-2.5 py-0.5 text-badge text-notice-bg"
      >
        {mark}
      </span>
      <div className="min-w-0 flex-1 basis-[11rem]">
        <p className="text-summary">{title}</p>
        {children != null && <p className="mt-0.5 text-meta opacity-90">{children}</p>}
      </div>
    </div>
  );
}
