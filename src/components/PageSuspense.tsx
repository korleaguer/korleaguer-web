import { Suspense, type ReactNode } from "react";

/**
 * 화면 내용을 받는 동안 회색 뼈대를 보이고, 내용이 오면 내용이 12px 아래에서 살짝 떠오르며 들어온다(globals.css .content-in).
 * '동작 줄이기'면 움직이지 않는다.
 * 브라우저 화면 전환 기능(View Transitions)은 쓰지 않는다. 전환이 도는 0.4~1초 동안 누름이 버튼이 아니라 문서 전체로 가서,
 * 화면이 뜨자마자 누른 버튼이 먹지 않았다(#520). CSS 움직임은 누름을 막지 않는다
 */
export default function PageSuspense({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <div className="content-in">{children}</div>
    </Suspense>
  );
}
