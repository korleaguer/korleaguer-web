"use client"; // 입력하는 대로 주소를 바꾸고, '검색' 버튼으로 입력칸을 열고 닫아야 해서 클라이언트 컴포넌트다.

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { NewsStory } from "@/lib/api";
import { haptic, useInApp } from "@/lib/app";
import { NEWS_QUERY_MAX, newsHref } from "@/lib/news";
import { revealInRow } from "@/lib/scroll";
import LoadingDots from "@/components/LoadingDots";

/** 입력을 멈추고 이만큼 지나면 찾는다(글자마다 서버에 묻지 않게) */
const TYPING_PAUSE_MS = 350;
/** 한글 글자로 끝나면 이만큼 기다린다. 마지막 글자는 받침이 붙거나('계야' → '계약') 받침이 다음 글자로 넘어가며('툿' → '투수') 아직 바뀐다 */
const HANGUL_PAUSE_MS = 700;
/**
 * 낱자모(ㄱ·ㅏ, 천지인 ㆍ)로 끝나면 이만큼 기다린다. 보통은 다음 키로 글자가 되지만, 지우다 멈추거나('김하성' → '김하ㅅ')
 * 천지인 'ㆍ'에서 손을 뗀 채로 두면 결국 친 그대로 찾는다. 찾지 않고 기다리기만 했더니 입력칸 글과 목록(앞 검색어 결과)이
 * 어긋난 채 남고, 바깥을 눌러도 입력칸이 닫히지 않았다(리뷰 지적)
 */
const JAMO_PAUSE_MS = 1500;

/**
 * 친 말로 찾기까지 기다릴 시간. 한글을 치는 도중의 중간 글자('ㄱ'·'김ㅎ'·'계야'·'툿')로 찾으면 '기사가 없어요'가 잠깐 보였다.
 * - 낱자모(ㄱ·ㅏ, 천지인 ㆍ)로 끝나면 아직 글자를 만드는 중이라 오래 기다린다(JAMO_PAUSE_MS, 엔터는 바로)
 * - 한글 글자로 끝나면 조금 더 기다린다. 받침 유무로 나누면 '계야'(받침 없음)처럼 다음 키에 받침이 붙을 글자로 찾았다
 * - 나머지('FA', 띄어쓰기로 끝남)는 그대로
 * 조합 중 표시(isComposing)는 쓰지 않는다: 아이폰 한글 자판은 조합 이벤트를 믿기 어렵고, PC 한글 입력기는 다 친 마지막
 * 글자도 다음 키를 누를 때까지 조합 중이라 그것을 기다리면 멈춰도 찾지 않는다
 */
function typingPause(text: string): number {
  const code = text.charCodeAt(text.length - 1);
  if ((code >= 0x3131 && code <= 0x318e) || (code >= 0x1100 && code <= 0x11ff)) return JAMO_PAUSE_MS;
  if (code >= 0xac00 && code <= 0xd7a3) return HANGUL_PAUSE_MS;
  return TYPING_PAUSE_MS;
}

/** 손가락으로 쓰는 기기(휴대폰·태블릿). 화면 자판을 쓰니 검색 뒤 키보드를 내리고, 엔터는 손으로 누른 것으로 본다 */
function isFingerDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

/**
 * 뉴스 탭의 이번 주 이야기 줄과 검색(이슈 #214·#219·#678). 이야기('키움 복귀설')를 고르면 그 이야기 기사만(주소 ?story=),
 * 검색은 제목(영어 기사는 한국어 제목)에 그 말이 있는 기사만 보인다(주소 ?q=). 둘 다 고른 선수 안에서고, 한 번에 하나만 쓴다.
 * 검색은 요약을 보지 않는다: 목록에 제목만 보여 요약에만 있는 기사는 왜 나왔는지 알 수 없었다(이슈 #217).
 * - 휴대폰: 검색창 대신 이야기 알약 줄(가로로 밀어 본다). 이 탭은 새 소식을 훑으러 오고 글자를 쳐서 찾는 일은 드물어,
 *   키보드 없이 눌러 보게 했다(사용자 11-15 시안 C). 누르면 그 이야기로 거르고 파랗게 켜지며, 켜진 알약을 다시 누르면 끈다.
 *   줄 맨 앞 '검색' 버튼(돋보기 + 글자, 사용자 결정 11-17)을 누르면 입력칸이 열린다. 취소는 열기 전 상태로 돌린다.
 *   친 말은 줄 맨 앞에 켜진 알약으로 남아 무엇으로 걸렀는지 늘 보인다. 이야기가 없는 선수도
 *   같은 자리에 같은 '검색' 버튼을 둔다(예전에는 입력칸이 대신 나와 선수에 따라 조작이 달랐다, 사용자 결정 11-17).
 * - PC: 입력칸은 늘 보이고 그 밑에 알약을 늘 보인다(자리가 넉넉하다).
 * - 입력하다 잠깐 멈추면 바로 찾고(한글을 치는 도중에는 조금 더 기다린다, typingPause), 검색 키(엔터)를 누르면 곧바로
 *   찾으면서 키보드를 내린다. 친 말은 기록을 쌓지 않는다(replace, 글자마다 '뒤로'가 쌓이지 않게). 알약(줄의 알약과 휴대폰
 *   입력칸 밑 알약 모두)은 브라우저에서만 기록을 쌓아 '뒤로'가 앞에 고른 이야기로 돌아간다(선수 고르기와 같다, NewsPlayerPicker).
 * - 이야기는 api가 지금 범위의 최근 7일 기사에서 고른다(3건 이상인 것만, 최대 6개). 예전에는 '다저스'·'수비' 같은 낱말이었는데 무슨
 *   일인지 알 수 없어 누를 이유가 약했다(사용자 12-27). 알약에는 이름만 쓰고 기사 수는 붙이지 않는다(이슈 #585). '계약 143건'처럼
 *   수가 붙으면 이름표 없는 휴대폰 줄이 기사 분류 탭처럼 보였다. Google 뉴스·네이버 뉴스의 키워드 칩도 말만 둔다.
 * - 거르기·검색 결과가 오면 화면 낭독기에 한 줄로 알린다(늘 있는 상태 줄, WCAG 4.1.3). 눈으로는 목록이 결과라
 *   목록 위에 건수 줄을 따로 두지 않는다.
 */
export default function NewsSearch({
  player,
  query,
  story,
  stories,
  status,
}: {
  /** 거른 선수(전체면 null). 그 선수 기사 안에서 찾는다 */
  player: string | null;
  /** 지금 주소의 검색어. 이야기를 골랐으면 null */
  query: string | null;
  /** 지금 주소의 이야기 이름 */
  story: string | null;
  /** 지금 범위의 이번 주 이야기(검색어나 이야기로 걸렀어도 온다, korleaguer-server#618) */
  stories: NewsStory[];
  /** 화면 낭독기에 알릴 지금 결과 한 줄('제목에 ‘FA’ 들어간 기사 18건', '이정후 기사') */
  status: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  // 휴대폰 줄 맨 앞 '검색' 버튼. 입력칸을 닫으면 포커스를 여기로 돌린다(closeInput)
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [value, setValue] = useState(query ?? "");
  const [focused, setFocused] = useState(false);
  const [pending, startTransition] = useTransition();
  // 휴대폰에서 '검색' 버튼으로 입력칸을 연 상태(PC는 입력칸이 늘 보여 쓰지 않는다)와, 열 때 거르던 것(취소하면 여기로 돌린다)
  const [open, setOpen] = useState(false);
  const openedWith = useRef<Filter>(NO_FILTER);
  const storiesLabelId = useId();
  // 휴대폰 알약 줄: 고른 이야기가 화면 밖이면 보이는 곳으로 옮긴다. 목록의 주제 카드('기사 3건 ›')로 들어오면 알약을 누른 것이
  // 아니라서, 그대로 두면 무엇으로 걸렀는지 보이지 않는다(이슈 #698)
  const chipsRef = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const list = chipsRef.current;
    const chip = story === null ? null : list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && chip) revealInRow(list, chip, "center");
  }, [story]);
  const inApp = useInApp();

  // 주소의 검색어가 밖에서 바뀌면(알약, 뒤로 가기, 선수 바꾸기) 입력칸도 맞춘다. 입력하는 중에는 건드리지 않는다
  const [shownQuery, setShownQuery] = useState(query);
  if (query !== shownQuery) {
    setShownQuery(query);
    if (!focused) setValue(query ?? "");
  }

  // 화면 낭독기 상태 줄에 둘 글. 처음 그릴 때는 비워 화면을 열자마자 읽지 않고, 결과가 와서 문구가 바뀔 때만 채운다.
  // 치는 동안에는 결과가 오기 전이라 바뀌지 않아 글자마다 읽지 않는다. 새로 그려지는 결과 없음 안내에 role을 다는 대신
  // 늘 있는 줄의 글만 바꾼다(새로 생긴 알림 영역은 낭독기가 놓칠 수 있다)
  const [heardStatus, setHeardStatus] = useState(status);
  const [spoken, setSpoken] = useState("");
  if (status !== heardStatus) {
    setHeardStatus(status);
    setSpoken(status);
  }

  // 마지막으로 거르라고 한 것(검색어나 이야기). 주소(query·story)는 결과가 와야 바뀌어서, 그 사이에 지우거나 고친 것을 견줄 때 이 값을 본다
  // (주소만 보면 'a'를 치고 결과 전에 지울 때 '이미 빈 칸'으로 보고 찾지 않아, 입력칸은 비었는데 목록은 'a'로 남았다)
  const requested = useRef<Filter>({ q: query, story });
  useEffect(() => {
    requested.current = { q: query, story };
  }, [query, story]);

  // 선수를 바꾸면(또는 화면을 떠나면) 기다리던 검색을 버린다. 옛 선수로 찾아 방금 고른 선수를 덮지 않게
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [player],
  );

  /**
   * 검색어나 이야기로 거른다(주소 ?q=·?story=). 보통은 기록을 쌓지 않는다(친 말·지우기·취소: 글자마다 '뒤로'가 쌓이지 않게).
   * push면 기록을 쌓는다(입력칸 밑 알약으로 고른 이야기, pick)
   */
  function go(next: Filter, push = false) {
    if (timer.current) clearTimeout(timer.current);
    if (next.q === requested.current.q && next.story === requested.current.story) return;
    requested.current = next;
    const href = newsHref(player, next.q, next.story);
    startTransition(() => {
      if (push) router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    });
  }

  /** 친 말로 찾는다. 고른 이야기는 끈다. 찾던 말이 그대로면(빈 칸 그대로 포함) 아무것도 바꾸지 않는다 */
  function search(text: string) {
    const q = text.trim() || null;
    if (q === requested.current.q) {
      if (timer.current) clearTimeout(timer.current);
      return;
    }
    go({ q, story: null });
  }

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    // 한글을 치는 도중에는 서둘러 찾지 않는다(typingPause). 엔터는 언제나 바로 찾는다(onSubmit)
    timer.current = setTimeout(() => search(next), typingPause(next));
  }

  /** '검색' 버튼: 입력칸을 열고 바로 입력(키보드). iOS는 누른 순간에 포커스해야 키보드가 올라와서 먼저 화면에 그린 뒤 포커스한다 */
  function openInput() {
    haptic("select");
    openedWith.current = { q: query, story };
    flushSync(() => setOpen(true));
    inputRef.current?.focus();
  }

  /**
   * '검색' 버튼으로 연 입력칸을 닫고(update로 입력칸 글도 함께 바꾼다) 포커스를 둘 곳을 정한다(APG 펼침 버튼: 닫으면 연 버튼으로).
   * 휴대폰 배치는 입력칸이 사라지니 먼저 화면에 그린 뒤 '검색' 버튼으로 옮긴다(그대로 두면 포커스가 사라진 칸에 남아 화면 낭독기와
   * 키보드가 문서 처음으로 돌아갔다). 입력칸이 그대로 보이면(PC 배치) 손가락 기기만 키보드를 내리고,
   * 마우스·키보드 기기는 입력칸에 둔다. 화면은 움직이지 않는다(아이폰이 버튼 쪽으로 튀지 않게).
   * 옮긴 버튼의 포커스 테두리는 키보드로 닫았을 때만 그린다(byKeyboard, 아는 브라우저만). 손으로 누른 뒤 파란 테두리가
   * 남으면 고른 것처럼 보인다. 기기 종류(손가락 기기)로 나누면 키보드를 단 태블릿에서 Tab·엔터로 닫아도 테두리가 사라졌다
   */
  function closeInput(update: () => void, byKeyboard: boolean) {
    flushSync(() => {
      update();
      setOpen(false);
    });
    const button = openButtonRef.current;
    if (button && button.getClientRects().length > 0) {
      button.focus({ preventScroll: true, focusVisible: byKeyboard } as FocusOptions);
    } else if (isFingerDevice()) {
      inputRef.current?.blur();
    }
  }

  /** 취소: 입력칸을 닫고 열기 전 검색어나 이야기로 돌린다(그 사이 친 말은 버린다) */
  function cancel(byKeyboard: boolean) {
    const back = openedWith.current;
    go(back);
    closeInput(() => setValue(back.q ?? ""), byKeyboard);
  }

  /**
   * 입력칸 밑 이야기 고르기. 줄의 알약(FilterChip)과 같이 브라우저에서는 기록을 쌓아 '뒤로'가 고르기 전 목록으로 돌아오고,
   * 앱 안에서는 쌓지 않는다(앱의 뒤로 버튼·안드로이드 뒤로 키가 알약을 한 칸씩 되돌리지 않게). 예전에는 늘 바꿔치기라
   * 브라우저에서 이 알약으로 고른 뒤 '뒤로'를 누르면 고르기 전 목록이 아니라 그 앞 화면(뉴스 탭 밖)으로 갔다
   */
  function pick(name: string, byKeyboard: boolean) {
    haptic("select");
    go({ q: null, story: name }, !inApp);
    closeInput(() => setValue(""), byKeyboard);
  }

  /**
   * 줄의 알약으로 옮겨 갈 때: 기다리던 검색과 아직 찾지 않은 친 말을 버린다. 그대로 두면 PC에서 말을 친 직후 알약을 눌렀을 때
   * 뒤늦은 검색이 방금 고른 이야기를 덮었다(이슈 #678)
   */
  function dropTyping() {
    if (timer.current) clearTimeout(timer.current);
    setValue("");
  }

  // 고른 이야기가 지금 목록에 없으면(지난 이야기의 옛 주소) 줄 맨 앞에 켜진 알약으로 더해, 무엇으로 걸렀는지 보이고 끌 수 있게 한다
  const names = stories.map((s) => s.name);
  const shownNames = story !== null && !names.includes(story) ? [story, ...names] : names;
  const hasStories = shownNames.length > 0;
  // 휴대폰에서 입력칸은 '검색' 버튼으로 열었을 때만 보인다. 이야기가 없는 선수도 줄 맨 앞 같은 버튼으로 연다(예전에는
  // 그 선수만 같은 자리에 입력칸이 대신 나와 선수에 따라 조작이 달랐다, 운영 5명 중 2명, 사용자 결정 11-17).
  // 버튼 줄과 입력칸은 같은 높이(44px)라 열고 닫아도 아래 목록이 움직이지 않는다(open이면 입력 줄, 아니면 알약 줄)
  // 휴대폰에서 연 입력칸이 비어 있으면 그 밑에 이야기(누르면 그 이야기로 거르고 줄로 돌아간다). PC는 줄이 늘 보인다
  const showStoriesUnderInput = open && focused && value.trim() === "" && hasStories;
  // 요약·본문은 찾지 않아 '제목'을 늘 적는다(선수를 고른 때도 빠지지 않게). 입력칸 이름(화면 낭독기)으로도 같은 말을 써서
  // 보이는 말과 음성 명령으로 부르는 말이 같다(WCAG 2.5.3). '…제목에서 찾기'는 375px 휴대폰 큰 글씨 1.5배에서 끝이 잘렸다
  const placeholder = player ? `${player} 기사 제목 검색` : "기사 제목 검색";

  return (
    <div>
      <div
        // 입력 줄(입력칸·지우기·취소)과 그 밑 이야기를 한 덩어리로 본다. 그 안에서 Tab으로 옮겨 갈 때는 입력칸을 닫지 않는다
        // (입력칸만 보던 때는 '지우기'·'취소'로 Tab을 누르는 순간 입력칸이 닫혀 버튼까지 사라졌다)
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          setFocused(false);
          // '검색' 버튼으로 연 입력칸에서 다른 곳을 누르면, 친 말이 이미 찾은 말과 같을 때(새로 찾을 것이 없을 때) 도로 줄로.
          // 지운 경우(빈 칸)도 닫혀 빈 입력칸이 남지 않고, 찾은 말은 줄 맨 앞 알약으로 보인다
          if (open && value.trim() === (requested.current.q ?? "")) setOpen(false);
        }}
      >
        <div className={open ? "flex items-center gap-1" : "hidden lg:flex"}>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              search(value);
              // 손가락 기기의 엔터는 화면 자판의 '검색' 키라 손으로 누른 것으로 본다(키보드 테두리를 그리지 않는다)
              closeInput(() => {}, !isFingerDevice());
            }}
            // 테두리는 입력칸 전용 색(바탕 대비 3:1 이상). 알약·'검색' 버튼의 옅은 line 선과 달리 '글을 치는 칸'으로 보여야 한다
            className="flex h-[max(2.75rem,44px)] min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface px-3 shadow-[0_0_0_1px_var(--field-line)] focus-within:shadow-[0_0_0_2px_var(--accent)]"
          >
            <SearchIcon className="size-4 shrink-0 text-muted" />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              aria-label={placeholder}
              placeholder={placeholder}
              maxLength={NEWS_QUERY_MAX}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              // 손가락 기기에서는 globals.css가 글자를 16px 아래로 두지 않는다(아이폰이 작은 입력칸을 누르면 화면을 키운다, 이슈 #264)
              className="min-w-0 flex-1 self-stretch bg-transparent text-body outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
            />
            {/* 찾는 동안 점 3개(결과가 오면 사라진다) */}
            {pending && (
              <span aria-hidden className="loading-dots shrink-0 text-muted">
                <span />
                <span />
                <span />
              </span>
            )}
            {value !== "" && (
              <button
                type="button"
                aria-label="검색어 지우기"
                // 누르는 동안 입력칸이 포커스를 잃지 않게(지운 뒤 바로 다시 입력하거나 알약을 고를 수 있게)
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  setValue("");
                  search("");
                  inputRef.current?.focus();
                }}
                className="press tap-target -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-surface-2"
              >
                <ClearIcon className="size-4" />
              </button>
            )}
          </form>
          {open && (
            <button
              type="button"
              // 누르는 순간 입력칸이 포커스를 잃어 버튼이 사라지기 전에 누르게 한다(닫기는 cancel이 한다).
              // 키보드(엔터·스페이스)로 누른 click은 detail이 0이다
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => cancel(e.detail === 0)}
              className="press tap-target shrink-0 cursor-pointer px-2 text-button text-accent-ink lg:hidden"
            >
              취소
            </button>
          )}
        </div>
        {showStoriesUnderInput && (
          <div className="mt-2.5 px-1 lg:hidden">
            <p className="text-caption text-muted">{player ? `${player} 이번 주 이야기` : "이번 주 이야기"}</p>
            {/* 여러 줄로 감기면 넓힌 누름 영역(44px)이 줄 사이에서 겹치지 않게 줄 사이를 max(12px 상당, 44px − 알약 높이)로 */}
            <ul className="mt-1.5 flex flex-wrap gap-x-1.5 gap-y-[max(0.75rem,calc(44px-2rem))]">
              {shownNames.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    // 누르는 순간 입력칸이 포커스를 잃어 알약이 사라지기 전에 고르게 한다(키보드로 누르면 detail이 0)
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={(e) => pick(name, e.detail === 0)}
                    aria-label={storyLabel(name, false)}
                    className="press tap-target inline-flex cursor-pointer items-center rounded-full bg-surface px-3 py-1.5 text-button text-foreground shadow-[0_0_0_1px_var(--line)] hover:bg-surface-2"
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {/* 휴대폰은 이 줄이 늘 있다(맨 앞 '검색' 버튼, 이야기가 없는 선수도). PC는 이야기가 있을 때만 보인다
          (입력칸은 위에 늘 있고 직접 친 말 알약은 휴대폰에만 둔다. 예전에는 알약이 없는 선수를 검색하면 PC에 이름표만 남았다).
          PC: 입력칸 밑에 이름표 '이번 주 이야기'와 알약(여러 줄로). 이름표는 목록 밖에 두고 목록 이름으로 잇는다(예전에는
          목록 항목이라 화면 낭독기가 알약 수를 하나 더 셌다). 이름표는 알약 첫 줄 가운데 높이에 맞춘다(알약 2.25rem, 글 1rem) */}
      <div className={`lg:mt-2.5 lg:items-start lg:gap-1.5 ${hasStories ? "lg:flex" : "lg:hidden"}`}>
        {/* 휴대폰은 이름표를 보이지 않는다('검색' 버튼과 알약만, 사용자 11-15 시안 C). 목록 이름에는 고른 선수를 붙인다 */}
        <p id={storiesLabelId} className="hidden shrink-0 pr-1 pt-2.5 text-caption text-muted lg:block">
          {player && <span className="sr-only">{`${player} `}</span>}
          이번 주 이야기
        </p>
        <ul
          ref={chipsRef}
          // 이야기가 없으면 '검색' 버튼(과 직접 친 말)뿐이라 '이번 주 이야기' 목록 이름을 달지 않는다
          aria-labelledby={hasStories ? storiesLabelId : undefined}
          // 휴대폰: 화면 양끝까지 밀어 볼 수 있게 main의 좌우 여백만큼 넓힌다(선수 알약 줄과 같다). PC: 이름표 옆에 여러 줄로
          className={`${open ? "hidden" : "flex"} no-scrollbar -mx-3 items-center gap-1.5 overflow-x-auto overflow-y-hidden px-3 py-[max(0.25rem,calc(22px-1.125rem))] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex lg:min-w-0 lg:flex-1 lg:flex-wrap lg:overflow-visible lg:px-0 lg:py-0`}
        >
          <li className="shrink-0 lg:hidden">
            <button
              ref={openButtonRef}
              type="button"
              // 돋보기만 있으면 검색인 줄 알아보기 어려워 '검색' 글자를 붙인다(아이콘 + 글자, 사용자 결정 11-17).
              // 높이는 옆 알약과 같은 36px라 줄 높이가 그대로다. 글자는 돋보기와 같은 흐린 색이라 이야기(본문 글자)보다
              // 앞에 나서지 않는다. 이름은 보이는 글자로 시작한다(음성 명령으로 부를 수 있게, WCAG 2.5.3)
              aria-label={`검색, ${player ? `${player} ` : ""}기사 제목에서 찾기`}
              onClick={openInput}
              className="press tap-target flex h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-surface pl-2.5 pr-3 text-label text-muted shadow-[0_0_0_1px_var(--line)] hover:bg-surface-2"
            >
              <SearchIcon className="size-4 shrink-0" />
              검색
            </button>
          </li>
          {query !== null && (
            // 직접 친 말. PC는 입력칸에 이미 보여 알약은 휴대폰에만
            <li className="shrink-0 lg:hidden">
              <FilterChip text={query} label={`${query}, 검색 끄기`} href={newsHref(player)} on replace={inApp} onNavigate={dropTyping} />
            </li>
          )}
          {shownNames.map((name) => {
            const on = name === story;
            return (
              <li key={name} className="shrink-0">
                <FilterChip
                  text={name}
                  label={storyLabel(name, on)}
                  href={newsHref(player, null, on ? null : name)}
                  on={on}
                  replace={inApp}
                  onNavigate={dropTyping}
                />
              </li>
            );
          })}
        </ul>
      </div>
      <p role="status" className="sr-only">
        {spoken}
      </p>
    </div>
  );
}

/** 목록을 거르는 것: 검색어나 이야기. 한 번에 하나만 쓴다 */
type Filter = { q: string | null; story: string | null };

const NO_FILTER: Filter = { q: null, story: null };

/**
 * 이야기 알약의 화면 낭독기 이름. 보이는 글자('키움 복귀설')로 시작해야 음성 명령으로 부를 수 있다(WCAG 2.5.3).
 * 그 뒤에 누르면 할 일을 붙인다
 */
function storyLabel(name: string, on: boolean): string {
  return `${name}, ${on ? "이야기 끄기" : "이 이야기 기사만 보기"}`;
}

/**
 * 알약 하나(이야기나 직접 친 말). 누르면 그것으로 거르고(켜짐), 켜진 것을 누르면 끈다. 주소만 바꾸고, 기록은 브라우저에서만 쌓는다
 * (replace는 앱 안: 앱의 뒤로 버튼·안드로이드 뒤로 키가 알약을 한 칸씩 되돌리지 않게)
 */
function FilterChip({
  text,
  label,
  href,
  on,
  replace,
  onNavigate,
}: {
  text: string;
  /** 화면 낭독기 이름(보이는 글자로 시작한다) */
  label: string;
  href: string;
  on: boolean;
  replace: boolean;
  /** 이 화면에서 옮겨 갈 때만 부른다(새 탭으로 열 때는 부르지 않는다) */
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      replace={replace}
      scroll={false}
      aria-current={on ? "true" : undefined}
      aria-label={label}
      onClick={() => haptic("select")}
      onNavigate={onNavigate}
      className={`press tap-target flex h-9 items-center whitespace-nowrap rounded-full px-3 text-label ${
        on
          ? "bg-accent-soft text-accent-ink"
          : "bg-surface text-foreground shadow-[0_0_0_1px_var(--line)] hover:bg-surface-2"
      }`}
    >
      <ChipPending>
        <span className="flex items-center gap-1">
          {text}
          {on && <ClearIcon className="-mr-0.5 size-3.5" />}
        </span>
      </ChipPending>
    </Link>
  );
}

/** 알약을 누르고 결과를 받는 동안 점 3개(Link 안에서만 쓸 수 있다) */
function ChipPending({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <LoadingDots loading={pending}>{children}</LoadingDots>;
}

function SearchIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className}>
      <circle cx="7" cy="7" r="4.75" />
      <path d="m10.5 10.5 3.25 3.25" />
    </svg>
  );
}

function ClearIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="currentColor">
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm2.53 3.97a.75.75 0 0 1 0 1.06L9.06 8l1.47 1.47a.75.75 0 1 1-1.06 1.06L8 9.06l-1.47 1.47a.75.75 0 0 1-1.06-1.06L6.94 8 5.47 6.53a.75.75 0 0 1 1.06-1.06L8 6.94l1.47-1.47a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}
