/**
 * 파랑 글자 링크·단추 끝의 꺾쇠(›). 옆 글자가 뜻을 말하므로 화면 낭독기는 건너뛴다. 글자 크기를 따라 커진다(size-3.5).
 * 줄 끝 회색 표시(Chevron)와 달리 글자색을 따른다.
 */
export default function LinkArrow() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3.5"
    >
      <path d="m6 4 4 4-4 4" />
    </svg>
  );
}
