"use client"; // 창을 열고 닫고, 로그아웃·탈퇴 서버 함수를 불러서 클라이언트 컴포넌트다.

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import BottomSheet from "@/components/BottomSheet";
import { GoogleG, KakaoSymbol, PROVIDER_NAME } from "@/components/ProviderMark";
import { logout, withdraw } from "@/lib/actions/account";
import { useAppFeature } from "@/lib/app";
import { noteMyChange } from "@/lib/appRefresh";
import type { Provider } from "@/lib/account";
import { callAction } from "@/lib/callAction";
import { markLoginStart } from "@/lib/loginMark";
import { toast } from "@/lib/toast";
import { useHistorySheet } from "@/lib/useHistorySheet";

/** 이 기기에서 마지막으로 로그인한 공급자(Provider 이름). 계정이 아니라 기기에 남는 표시라 로그아웃·탈퇴해도 지우지 않는다 */
const LAST_PROVIDER_KEY = "kl_last_provider";

/**
 * 머리글 오른쪽 사람 원과 그 창(12-08 로그인 1안). provider가 없으면 로그인 전이다.
 * - 로그인 전: 원(PC는 '로그인' 글자 버튼)을 누르면 로그인 창. 카카오·구글 버튼은 로그인 시작 주소(app/auth/login)로 간다(앱은 LoginStart).
 * - 로그인 뒤: 파란 원 안에 채운 사람 모양. 누르면 계정 창(어느 공급자로 로그인했는지, 로그아웃, 개인정보 처리방침, 탈퇴).
 *   탈퇴는 창 안에서 확인을 한 번 더 받는다. 원에는 공급자 표시를 붙이지 않는다(12-10, 이슈 #553): 다른 스포츠 앱도 공급자는
 *   계정 화면에만 쓰고, 구글은 버튼 밖에서 G 로고만 따로 쓰는 것을 막는다.
 * 창은 아래 창(640px 이상은 가운데 창)이고 뒤로 가기로 닫힌다(useHistorySheet).
 */
export default function AccountMenu({ provider, count }: { provider: Provider | null; count: number }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { open, openSheet, close, leave } = useHistorySheet("accountSheet", buttonRef);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // 창은 연 때의 상태로 그린다. 로그아웃·탈퇴가 쿠키를 바꾸면 머리글이 다시 그려져 provider가 먼저 null이 되는데,
  // 그대로 그리면 닫히기 전에 창이 잠깐 '로그인' 창으로 바뀐다
  const [sheetProvider, setSheetProvider] = useState(provider);

  // 로그인한 공급자를 이 기기에 남겨, 다음 로그인 창에서 그 버튼에 '최근 사용'을 단다. 다른 공급자로 들어가 계정이 둘이 되는 일을 줄인다
  useEffect(() => {
    if (provider === null) return;
    try {
      localStorage.setItem(LAST_PROVIDER_KEY, provider);
    } catch {
      // 기기 저장소를 막은 브라우저면 '최근 사용'을 달지 않는다
    }
  }, [provider]);

  function closeSheet() {
    setConfirming(false);
    close();
  }

  async function onLogout() {
    setBusy(true);
    const result = await callAction(logout);
    setBusy(false);
    if (!result.ok) {
      toast("로그아웃하지 못했어요", { tone: "error" });
      return;
    }
    // 앱의 다른 화면이 돌아올 때 로그아웃한 모습으로 다시 그리게 남긴다(탈퇴도 같다)
    noteMyChange();
    closeSheet();
    toast(count > 0 ? `로그아웃했어요. 이 브라우저의 내 선수 ${count}명은 그대로예요` : "로그아웃했어요", { tone: "success" });
  }

  async function onWithdraw() {
    setBusy(true);
    const result = await callAction(withdraw);
    setBusy(false);
    if (!result.ok) {
      toast("탈퇴하지 못했어요. 잠시 뒤 다시 해 주세요", { tone: "error" });
      return;
    }
    noteMyChange();
    closeSheet();
    toast("탈퇴했어요", { tone: "success" });
  }

  const title = sheetProvider === null ? "로그인" : confirming ? "탈퇴할까요?" : "계정";
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-label={provider === null ? "로그인" : `계정, ${PROVIDER_NAME[provider]}로 로그인됨`}
        onClick={() => {
          setSheetProvider(provider);
          openSheet();
        }}
        // 누르는 자리 44px, 보이는 원 32px. 원이 머리글 오른쪽 여백 선에 오게 오른쪽으로 당긴다.
        // 원은 옆 공유·뒤로 단추처럼 px로 둬서 앱 큰 글씨를 따르지 않는다. rem(size-8)일 때는 2배에서 원이 64px로 커져 누르는 자리(44px)
        // 밖으로 넘치고 공유 단추보다 훨씬 커 보였다(이슈 #545)
        // PC(768px 이상)의 로그인 전 모양은 '로그인' 글자 버튼(보이는 높이 36px, 누르는 자리는 44px)
        className={`press group -mr-[6px] grid h-[44px] shrink-0 place-items-center rounded-full focus-visible:outline-none ${provider === null ? "w-[44px] md:-mr-0 md:w-auto" : "w-[44px]"}`}
      >
        {provider === null ? (
          <>
            <span className="grid size-[32px] place-items-center rounded-full bg-surface-2 text-muted transition-[background-color] group-hover:bg-line group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-accent group-focus-visible:outline-solid md:hidden">
              <PersonIcon />
            </span>
            <span className="hidden h-9 items-center rounded-full bg-surface-2 px-3.5 text-button text-foreground transition-[background-color] group-hover:bg-line group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-accent group-focus-visible:outline-solid md:flex">
              로그인
            </span>
          </>
        ) : (
          // 로그인 전(회색 원, 선 사람)과 색만이 아니라 모양(채운 사람)으로도 다르다
          <span className="grid size-[32px] place-items-center rounded-full bg-accent-soft text-accent-ink transition-[filter] group-hover:brightness-95 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-accent group-focus-visible:outline-solid">
            <PersonIcon filled />
          </span>
        )}
      </button>
      {open && (
        <BottomSheet title={title} onClose={closeSheet} widthClassName="sm:max-w-sm">
          {sheetProvider === null ? (
            <LoginBody count={count} onLeave={leave} />
          ) : confirming ? (
            <WithdrawBody count={count} busy={busy} onCancel={() => setConfirming(false)} onWithdraw={onWithdraw} />
          ) : (
            <AccountBody
              provider={sheetProvider}
              count={count}
              busy={busy}
              onLogout={onLogout}
              onWithdraw={() => setConfirming(true)}
              onLeave={leave}
            />
          )}
        </BottomSheet>
      )}
    </>
  );
}

/** 로그인 창 몸: 한 줄 + 카카오·구글 버튼 + 받지 않는 정보와 처리방침 */
function LoginBody({ count, onLeave }: { count: number; onLeave: (event: { defaultPrevented: boolean }) => void }) {
  // 창은 화면이 다 그려진 뒤 열리므로 처음 그릴 때 바로 읽어도 서버 HTML과 어긋나지 않는다
  const [last] = useState(() => {
    try {
      return localStorage.getItem(LAST_PROVIDER_KEY);
    } catch {
      return null;
    }
  });
  return (
    <div className="pb-4 pt-2">
      <p className="text-reading">
        {count > 0 ? `내 선수 ${count}명을 다른 기기에서도 그대로 봐요` : "다른 기기에서도 같은 내 선수를 봐요"}
      </p>
      <div className="mt-5 space-y-3">
        {last === "KAKAO" && <LastUsed />}
        <LoginStart provider="kakao" className="press relative flex h-[50px] w-full items-center justify-center rounded-xl bg-[#FEE500] text-button text-black/85">
          <KakaoSymbol className="absolute left-4 size-[22px]" />
          카카오 로그인
        </LoginStart>
        {last === "GOOGLE" && <LastUsed />}
        <LoginStart
          provider="google"
          className="press relative flex h-[50px] w-full items-center justify-center rounded-xl border border-[#747775] bg-white text-button text-[#1F1F1F] dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3]"
        >
          <span className="absolute left-4 grid size-[22px] place-items-center">
            <GoogleG className="size-5" />
          </span>
          Google 계정으로 로그인
        </LoginStart>
      </div>
      <p className="mt-4 text-center text-caption text-muted">
        이름·이메일·사진은 받지 않아요 ·{" "}
        <Link href="/privacy" replace onClick={onLeave} className="press tap-target underline underline-offset-2 hover:text-foreground">
          개인정보 처리방침
        </Link>
      </p>
    </div>
  );
}

/**
 * 로그인 버튼 하나. 브라우저에서는 로그인 시작 주소(app/auth/login)로 가는 보통 링크다(공급자로 떠나는 주소라 Next 링크가 아니다).
 * 앱(로그인 기능이 있는 앱)에서는 버튼으로 그린다. 링크로 두면 앱이 '다른 화면 링크'로 보고 새 화면을 쌓는데, 그 화면 주소
 * (/auth/login/…)가 로그인 뒤 돌아갈 곳이 되어 로그인을 마치면 다시 로그인을 시작했다(#517). 버튼은 지금 화면에서 바로
 * api 로그인 주소로 옮긴다. 앱은 그 이동을 막고 시스템 로그인 창을 열며, 로그인을 마치면 지금 화면으로 돌아온다
 * (korleaguer-app lib/login.ts). 로그인 시작 주소가 남기던 '방금 로그인하러 감' 표시는 여기서 남긴다
 */
function LoginStart({ provider, className, children }: { provider: "kakao" | "google"; className: string; children: ReactNode }) {
  const appLogin = useAppFeature("login");
  if (!appLogin) {
    return (
      // 페이지가 아니라 공급자로 보내는 주소라 Next 링크가 아니라 보통 링크로 문서를 통째로 옮긴다
      <a href={`/auth/login/${provider}`} className={className}>
        {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        markLoginStart();
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Next 페이지가 아니라 api 로그인 주소다(앱이 이 이동을 막고 시스템 창을 연다)
        window.location.assign(`/oauth2/authorization/${provider}`);
      }}
    >
      {children}
    </button>
  );
}

/**
 * 그 로그인 버튼 바로 위 오른쪽의 '최근 사용'(이 기기에서 마지막으로 로그인한 공급자). 아래 버튼에 붙도록 위보다 아래 간격을 좁힌다.
 * 버튼 안이나 테두리에 걸치면 큰 글씨 2배에서 가운데 버튼 글자와 겹쳐 버튼 밖 줄로 둔다
 */
function LastUsed() {
  return <p className="!mb-1 text-right text-caption text-muted">최근 사용</p>;
}

/** 계정 창 몸: 사람 원 + 어느 공급자로 로그인했는지 + 로그아웃 + 처리방침·탈퇴 */
function AccountBody({
  provider,
  count,
  busy,
  onLogout,
  onWithdraw,
  onLeave,
}: {
  provider: Provider;
  count: number;
  busy: boolean;
  onLogout: () => void;
  onWithdraw: () => void;
  /** 처리방침으로 갈 때 창만 닫는다 */
  onLeave: (event: { defaultPrevented: boolean }) => void;
}) {
  return (
    <div className="pb-4 pt-3">
      {/* 머리글 원과 같은 사람 원. 공급자는 로고가 아니라 글자로 쓴다(원 둘레가 노랗게 튀지 않게, 구글 G 단독 사용 금지).
          굵은 줄은 내 선수 수, 공급자는 흐린 줄에 둔다(12-12, 이슈 #557). 공급자마다 다른 계정이라 새 기기에서 어느 쪽으로
          로그인해야 같은 내 선수가 보이는지 알 곳이 여기뿐이어서 빼지 않는다 */}
      <div className="flex items-center gap-3.5">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
          <PersonIcon filled className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-reading font-semibold">내 선수 {count}명</p>
          {/* 375px에서 한 줄에 들어가는 길이로 둔다. 좁은 화면·큰 글씨에서 줄이 나뉘면 끝 낱말만 떨어지지 않게 고르게 나눈다 */}
          <p className="mt-0.5 text-balance text-meta text-muted">
            {PROVIDER_NAME[provider]} 계정 · 다른 기기에서도 {PROVIDER_NAME[provider]}로 로그인
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onLogout}
        className="press mt-6 h-[50px] w-full rounded-xl bg-surface-2 text-button text-foreground hover:bg-line disabled:opacity-60"
      >
        로그아웃
      </button>
      <div className="mt-3 flex items-center justify-between">
        <Link href="/privacy" replace onClick={onLeave} className="press tap-target text-meta text-muted hover:text-foreground">
          개인정보 처리방침 ›
        </Link>
        <button
          type="button"
          onClick={onWithdraw}
          className="press tap-target text-meta text-muted underline underline-offset-2 hover:text-foreground"
        >
          탈퇴
        </button>
      </div>
    </div>
  );
}

/** 탈퇴 확인 몸: 무엇이 지워지는지 + 취소·탈퇴 */
function WithdrawBody({
  count,
  busy,
  onCancel,
  onWithdraw,
}: {
  count: number;
  busy: boolean;
  onCancel: () => void;
  onWithdraw: () => void;
}) {
  return (
    <div className="pb-3 pt-3">
      <ul className="list-disc space-y-1 pl-5 text-reading">
        <li>{count > 0 ? `계정과 저장한 내 선수 ${count}명을 지워요` : "계정을 지워요"}</li>
        <li>모든 기기에서 로그아웃돼요</li>
        <li>되돌릴 수 없어요</li>
      </ul>
      <p className="mt-3 text-meta text-muted">이 브라우저에 있는 내 선수 목록은 남아요</p>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        {/* 확인으로 바뀌면 누른 '탈퇴' 버튼이 사라져 포커스를 잃는다. 되돌릴 수 없는 일이라 안전한 '취소'에 포커스를 둔다 */}
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          className="press h-[50px] rounded-xl bg-surface-2 text-button text-foreground hover:bg-line"
        >
          취소
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onWithdraw}
          className="press h-[50px] rounded-xl bg-foreground text-button text-surface disabled:opacity-60"
        >
          탈퇴
        </button>
      </div>
    </div>
  );
}

/** 사람 모양. 로그인 전은 선, 로그인 뒤(filled)는 채운 모양 */
function PersonIcon({ filled = false, className = "size-[18px]" }: { filled?: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="10" cy="7" r="3.2" />
      <path d={filled ? "M3.8 16.6c.9-2.9 3.3-4.4 6.2-4.4s5.3 1.5 6.2 4.4z" : "M3.8 16.6c.9-2.9 3.3-4.4 6.2-4.4s5.3 1.5 6.2 4.4"} />
    </svg>
  );
}
