"use client"; // 누르는 즉시 별 모양을 바꾸고 서버 함수를 불러야 해서 클라이언트 컴포넌트다.

import StarIcon from "@/components/StarIcon";
import { useMyPlayerToggle } from "@/lib/useMyPlayerToggle";

interface Props {
  playerId: number;
  nameKo: string;
  /** 지금 내 선수인지(쿠키 기준) */
  initialOn: boolean;
  className?: string;
}

/**
 * 내 선수 넣기·빼기 별표 버튼(별 + "내 선수" 글씨 알약). 이름이 보이는 글자로 시작한다(WCAG 2.5.3, 11-17 전수조사): 음성 조작으로 보이는 글자를 말하면 눌려야 하는데,
 * 예전 이름 "이정후 내 선수"에는 '내 선수에 넣기'가 없었다. 보이는 글자가 상태마다 달라 이름도 바뀌므로 aria-pressed 없는
 * 보통 버튼이고, 이름은 누르면 할 일이다: 꺼지면 "내 선수에 넣기, 이정후", 켜지면 "내 선수에서 빼기, 이정후".
 * 이름이 바뀌는 버튼에 aria-pressed까지 두면 "내 선수, 이정후, 누름"처럼 상태를 두 번 말하고, 켜고 끌 때 다른 버튼처럼 들린다
 * (WAI-ARIA APG 버튼: 켜고 끄는 버튼은 이름을 바꾸지 않는다, PR #291 리뷰)
 */
export default function MyPlayerToggle({ playerId, nameKo, initialOn, className = "" }: Props) {
  // ref: 알림의 '되돌리기'·'다시 시도'를 누르면 알림과 함께 사라지는 포커스를 이 버튼으로 돌려받는다
  const { on, pending, toggle, ref } = useMyPlayerToggle(playerId, initialOn, nameKo);
  const pillText = on ? "내 선수" : "내 선수에 넣기";
  const pillAction = on ? "내 선수에서 빼기" : "내 선수에 넣기";

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <button
        ref={ref}
        type="button"
        aria-label={`${pillAction}, ${nameKo}`}
        onClick={toggle}
        className={`press tap-target inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-label transition duration-150 ${on ? "bg-accent-soft text-accent-ink" : "bg-surface-2 text-neutral-pill-fg hover:text-foreground"} ${pending ? "opacity-70" : ""}`}
      >
        <StarIcon filled={on} className="size-4" />
        <span aria-hidden>{pillText}</span>
      </button>
    </span>
  );
}
