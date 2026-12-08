// 카카오·구글 로그인 표시. 버튼과 계정 창, 머리글 사람 원의 작은 표시가 같이 쓴다.
// 모양과 색은 두 회사의 로그인 버튼 안내를 따른다: 카카오는 노란 바탕(#FEE500)에 검은 말풍선, 구글은 네 색 G.
import type { Provider } from "@/lib/account";

export const PROVIDER_NAME: Record<Provider, string> = { KAKAO: "카카오", GOOGLE: "구글" };

/** 카카오 말풍선(검정). 크기는 className으로 */
export function KakaoSymbol({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className}>
      <path
        fill="#000"
        d="M12 3.2c-5.3 0-9.6 3.4-9.6 7.6 0 2.7 1.8 5.1 4.5 6.4-.2.7-.7 2.6-.8 3-.1.5.2.5.4.4.2-.1 2.6-1.7 3.6-2.4.6.1 1.3.1 1.9.1 5.3 0 9.6-3.4 9.6-7.6S17.3 3.2 12 3.2z"
      />
    </svg>
  );
}

/** 구글 네 색 G. 크기는 className으로 */
export function GoogleG({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** 동그란 공급자 표시(카카오는 노란 원 안 말풍선, 구글은 흰 원 안 G). size는 크기 클래스 */
export function ProviderDisc({ provider, size }: { provider: Provider; size: string }) {
  return provider === "KAKAO" ? (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-[#FEE500] ${size}`}>
      <KakaoSymbol className="size-[62%]" />
    </span>
  ) : (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-white shadow-[inset_0_0_0_1px_rgb(0_0_0/0.1)] ${size}`}>
      <GoogleG className="size-[58%]" />
    </span>
  );
}
