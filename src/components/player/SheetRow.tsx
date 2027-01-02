import type { ReactNode } from "react";
import Chevron from "@/components/Chevron";
import SheetOpener from "@/components/SheetOpener";

/**
 * 선수 페이지 시즌 성적 칸 맨 아래 카드의 한 줄 '제목 · 오른쪽 값 ›'(이슈 #564, 자리는 #685). 카드는 부르는 쪽이 그린다. 누르면 아래 창(640px 이상은
 * 가운데 창)에 그 칸을 통째로 연다: 'MLB 타자 중에서 · 종합 상위 60%', '시즌별 기록 · 2024–2026'.
 * children이 없으면(창에 보일 것이 없음) 누를 수 없는 같은 모양 줄이다
 */
export default function SheetRow({
  title,
  value,
  strong = false,
  stateKey,
  children,
}: {
  title: string;
  value: string;
  /** 오른쪽 값을 진한 파랑으로(창 안 막대의 '중간 위' 글자와 같다). 아니면 흐린 글자 */
  strong?: boolean;
  stateKey: string;
  children?: ReactNode;
}) {
  const inner = (
    <>
      <span className="shrink-0 text-button">{title}</span>
      <span className={`ml-auto min-w-0 text-right tabular-nums ${strong ? "text-summary font-extrabold text-accent-ink" : "text-caption text-muted"}`}>{value}</span>
    </>
  );
  if (!children) {
    return <p className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5">{inner}</p>;
  }
  return (
    <SheetOpener
      stateKey={stateKey}
      sheetTitle={title}
      // 카드가 넘친 것을 자르므로(overflow-hidden) 포커스 테두리는 안쪽에 그린다
      className="press-soft flex min-h-14 w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-left focus-visible:-outline-offset-2"
      label={
        <>
          {inner}
          <Chevron />
        </>
      }
    >
      {children}
    </SheetOpener>
  );
}
