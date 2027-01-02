import Link from "next/link";
import { Suspense } from "react";
import AccountButton, { AccountButtonFallback } from "./AccountButton";
import AccountSlot from "./AccountSlot";
import AppBackButton from "./AppBackButton";
import HeaderTitle from "./HeaderTitle";
import LogoMark from "./LogoMark";
import ShareButton from "./ShareButton";
import SiteNav, { NavLinks } from "./SiteNav";
import ThemeButton from "./ThemeButton";

/**
 * 맨 위 흰 머리글. 로고 상자(파란 바탕에 쏘아 올린 공) + KOR Leaguer, 알약 모양 메뉴.
 * 앱 안에서는 위에 붙어 있고(토스처럼), 화면 제목이 지나가면 로고 대신 가운데에 그 제목을 보인다(HeaderTitle).
 */
export default function SiteHeader() {
  return (
    <header data-site-header className="group bg-surface shadow-[0_1px_0_var(--line)] in-app:sticky in-app:top-0 in-app:z-40">
      <div className="relative mx-auto flex h-14 max-w-[67.5rem] items-center gap-3 px-4 sm:px-6">
        {/* 앱(웹뷰) 안의 하위 화면에서만 보이는 '뒤로'. 현재 주소를 읽으므로 SiteNav처럼 Suspense 안에 둔다. */}
        <Suspense fallback={null}>
          <AppBackButton />
        </Suspense>
        {/* 브라우저에서는 홈으로 가는 링크. 앱 안에서는 숨기고 아래 글자 로고를 보인다.
            로고 그림이 26px이라 투명한 판(::before)으로 누름 영역을 넓힌다(이슈 #471): 위아래 9px씩(44px), 왼쪽은 머리글 여백 16px 끝까지,
            오른쪽은 4px. 오른쪽 '홈' 메뉴가 누름 영역을 사이 틈으로 넓혀 두어서 가운데 맞춘 44px 판(tap-target)은 너비가 41px만 남았다 */}
        <Link
          href="/"
          className="relative flex items-center gap-[7px] rounded-lg transition-[opacity,scale] duration-200 active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 motion-reduce:active:opacity-70 in-app:hidden before:absolute before:-inset-y-[9px] before:-right-1 before:-left-4 before:content-['']"
        >
          <Brand wordmarkClass="max-[30rem]:sr-only" />
        </Link>
        {/* 앱 안에서는 누를 수 없는 글자 로고. 홈은 앱 아래 '홈' 탭이 맡고, 다른 탭에서 누르면 탭 표시와 화면이 어긋난다.
            예전에는 링크에 손가락만 막아 두어 키보드·화면 낭독기로는 여전히 링크였고, 제목이 떠서 투명할 때도 포커스가 갔다(전수조사).
            제목이 뜨면(data-titled) 흐려진 뒤 visibility도 숨겨 낭독에서도 빠진다. 크기·간격은 위 링크와 같아 머리글 배치는 그대로다.
            앱은 누르는 것에만 글자 선택을 막는데(globals.css) 이 로고는 링크가 아니게 되어 그 목록에서 빠지므로, 길게 눌러도 글자가
            잡히거나 복사 메뉴가 뜨지 않게 직접 막는다.
            큰 글씨(앱 글자 배율)에서는 로고·글자·여백이 함께 커져 오른쪽 사람 원·공유 단추와 한 줄에 다 들어가지 않는다(2배에서 393~430px 폭,
            이슈 #545). 그때는 글자 'KOR Leaguer'만 둘째 줄로 내려가 로고 높이에서 잘려 보이지 않는다(낭독기는 읽는다). 좁은 휴대폰에서
            글자를 숨기는 것(Brand)과 같은 모양이고, 자리가 되면 그대로 한 줄이다. 예전에는 공유 단추가 화면 밖으로 밀렸다 */}
        <span className="hidden h-[1.625rem] min-w-0 flex-wrap items-center gap-[7px] overflow-hidden transition-[opacity,visibility] duration-200 select-none motion-reduce:transition-none in-app:flex group-data-titled:invisible group-data-titled:opacity-0">
          <Brand wordmarkClass="max-[24rem]:sr-only" />
        </span>
        {/* 현재 주소는 요청 때 알 수 있는 경우가 있어서 Suspense가 필요하다. 그동안은 표시 없는 메뉴를 보여 준다. */}
        <Suspense fallback={<NavLinks pathname={null} />}>
          <SiteNav />
        </Suspense>
        <span className="ml-auto hidden text-caption text-muted md:inline">해외파 한국 선수 기록 모아보기</span>
        {/* 앱 안에서만: 화면 제목이 지나가면 가운데에 그 제목. 현재 주소가 바뀌면 다시 보므로 Suspense 안에 둔다 */}
        <Suspense fallback={null}>
          <HeaderTitle />
        </Suspense>
        {/* 사람 원(로그인·계정 창, 12-08 로그인 1안). 앱 안에서는 시스템 로그인 창을 여는 앱에서만 보이고 공유 버튼 왼쪽에 선다(AccountSlot).
            로그인 상태를 읽으므로 Suspense 안에 둔다 */}
        <AccountSlot>
          {/* 밝은·어두운 화면 바꾸기. 앱 안에서는 앱 전체를 바꿀 수 있는 앱에서만 보인다 */}
          <ThemeButton />
          <Suspense fallback={<AccountButtonFallback />}>
            <AccountButton />
          </Suspense>
        </AccountSlot>
        {/* 앱 안에서만 보이는 공유 버튼. 현재 주소를 읽으므로 Suspense 안에 둔다 */}
        <Suspense fallback={null}>
          <ShareButton />
        </Suspense>
      </div>
    </header>
  );
}

/** 로고 상자 + 워드마크 'KOR Leaguer'. 브라우저에서는 홈 링크 안에, 앱 안에서는 링크 없이 그린다 */
function Brand({ wordmarkClass }: { wordmarkClass: string }) {
  return (
    <>
      <LogoMark className="size-[1.625rem] shrink-0" />
      {/* 영어 이름이라 화면 낭독기가 영어로 읽게 lang="en". 워드마크만 자간을 heading(-0.02em)보다 한 단계 좁힌다.
          좁은 화면은 글자를 숨기고 로고 그림만 둔다(wordmarkClass, 낭독기는 읽는다). 브라우저는 메뉴 4칸과 화면 바꾸기 단추·사람 원이
          한 줄에 들어가게 480px 이하(휴대폰 대부분, 글자 폭이 기기마다 조금 달라 여유를 둔다), 메뉴가 없는 앱은 384px 이하 */}
      <span lang="en" className={`whitespace-nowrap text-heading tracking-[-0.03em] ${wordmarkClass}`}>
        KOR Leaguer
      </span>
    </>
  );
}
