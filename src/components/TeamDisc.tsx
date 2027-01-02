"use client"; // 로고가 안 뜰 때(onError) 빈 칸으로 바꿔야 해서 클라이언트 컴포넌트다.

import { teamLogoUrl } from "@/lib/teams";
import { useImageFailed } from "@/lib/useImageFailed";

/**
 * 이적 소식의 팀 로고 원 칸(36px, small은 20px). 이적 소식 페이지가 쓰고, 홈과 선수 페이지의 이적 소식 카드는 줄 끝에 small로 둔다.
 * 밝은 모드는 surface-2, 다크 모드는 흰 칸(어두운 팀 로고가 묻히지 않게, DESIGN 팀 로고 규칙).
 * faded는 떠나는 팀: 흑백으로 흐리게(다크 모드는 흰 칸째 흐리게). 거론 팀이 없는 줄은 부르는 쪽이 칸째 두지 않는다. 로고를 못 받으면 '?'(faded면 빈 칸)
 */
export default function TeamDisc({ team, faded = false, small = false }: { team: string | null; faded?: boolean; small?: boolean }) {
  const logo = teamLogoUrl(team);
  const { failed, ref, onError } = useImageFailed(logo);
  if (!logo || failed) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted ${small ? "size-5 text-caption" : "size-9 text-label"}`}>
        {faded ? "" : "?"}
      </span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-surface-2 dark:bg-white ${small ? "size-5 p-0.5" : "size-9 p-1.5"} ${faded ? "dark:opacity-55" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 우리 서버를 거치지 않고 브라우저가 직접 받는다(TeamMark와 같다) */}
      <img
        ref={ref}
        src={logo}
        alt=""
        width={24}
        height={24}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={onError}
        className={`size-full object-contain ${faded ? "opacity-40 grayscale" : ""}`}
      />
    </span>
  );
}
