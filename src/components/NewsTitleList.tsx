import Link from "next/link";
import type { ReactNode } from "react";
import type { NewsHeadline } from "@/lib/api";
import { formatDate, formatTimeOn } from "@/lib/format";
import { titleLang } from "@/lib/news";
import { isKnownMoveKind, MOVE_DOT, MOVE_LABEL } from "@/lib/winterMoves";
import ExternalLinkIcon from "@/components/ExternalLinkIcon";
import NewsThumb from "@/components/NewsThumb";
import Words from "@/components/Words";

export interface NewsTitleItem extends Omit<NewsHeadline, "lead" | "summary" | "story"> {
  /** 여러 선수의 기사를 모았을 때 누구 기사인지. 한 명이면 null */
  who?: string | null;
  /** 그 기사 선수의 사진(우리가 호스팅). 기사 사진이 없거나 안 뜨면 썸네일 자리에 대신 보인다 */
  playerPhotoUrl?: string | null;
  /** 지난번에 뉴스 탭을 본 뒤 나온 기사면 true: 줄 왼쪽에 파란 점(뉴스 탭, 이슈 #210·#578) */
  isNew?: boolean;
  /**
   * 이적 소식 종류(서버 뉴스 목록 기사의 moveKind, korleaguer-server#563). 뉴스 탭은 받은 기사를 펼쳐 넘기므로 따로 옮겨 담지 않아도
   * 여기로 온다. 없거나(옛 api, 이적 소식이 아닌 기사) 웹이 모르는 종류면 아무것도 보이지 않는다
   */
  moveKind?: string | null;
  /** 날짜별 머리줄 아래 놓일 때 그 날짜 "2026-12-12"(timeOnly) */
  day?: string;
}

/**
 * 기사 제목 목록. 줄마다 (이적 소식 종류 ·) 누구 기사 · 언론사(외 N곳) · 날짜와 제목, 오른쪽에 기사 썸네일을 둔다
 * (사용자 11-11: "기사 제목만 가져오고 클릭하면 새로운 페이지에서 썸네일과 요약", 11-12: "썸네일 다시 넣어").
 * 요약은 목록에 두지 않고, 누르면 우리 기사 페이지(/news/{id})에서 큰 사진과 함께 본다. 기사 번호가 없는 옛 API면 원문을 새 탭으로 연다.
 * twoColumns면 PC(lg)에서 두 칸으로 나눈다(줄은 왼쪽에서 오른쪽으로 찬다).
 * 한 목록에서 앞 줄과 같은 기사 사진은 다시 쓰지 않고 선수 사진으로 바꾼다(언론사가 자료 사진을 돌려 써서
 * 나란히 같은 사진이 보였다, 이슈 #191).
 */
export default function NewsTitleList({
  items,
  twoColumns = false,
  timeOnly = false,
  highlight = null,
}: {
  items: NewsTitleItem[];
  twoColumns?: boolean;
  /** 날짜 대신 시각만(뉴스 탭처럼 날짜별 머리줄 아래 놓일 때) */
  timeOnly?: boolean;
  /** 제목에서 굵게 보일 검색어(대소문자 상관없이) */
  highlight?: string | null;
}) {
  return (
    <ul className={twoColumns ? "lg:grid lg:grid-cols-2 lg:gap-x-8" : undefined}>
      {withoutRepeatedPhotos(items).map((n, i) => (
        // 줄 사이에만 선을 긋는다. 두 칸이면 첫 줄 두 칸 모두 위 선이 없다
        <li
          key={n.id ?? n.url}
          data-news={n.id ?? n.url}
          className={i === 0 ? undefined : `border-t border-line ${twoColumns && i === 1 ? "lg:border-t-0" : ""}`}
        >
          <NewsTitleRow item={n} timeOnly={timeOnly} highlight={highlight} />
        </li>
      ))}
    </ul>
  );
}

/** 앞 줄에서 이미 쓴 기사 사진이면 그 줄의 기사 사진을 비운다(썸네일은 선수 사진으로 대신한다) */
export function withoutRepeatedPhotos<T extends NewsTitleItem>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.map((n) => {
    if (!n.imageUrl) return n;
    if (seen.has(n.imageUrl)) return { ...n, imageUrl: null };
    seen.add(n.imageUrl);
    return n;
  });
}

/** 글에서 검색어를 굵게(대소문자 상관없이). 검색어가 없거나 안 나오면 그대로 */
function Highlighted({ text, word }: { text: string; word: string | null }) {
  if (!word) return text;
  const lower = text.toLowerCase();
  const needle = word.toLowerCase();
  const parts: ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={at} className="bg-transparent font-bold text-accent-ink">
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    from = at + needle.length;
  }
  if (parts.length === 0) return text;
  parts.push(text.slice(from));
  return parts;
}

/** 새 기사 파란 점. 기준이 되는 글 칸(relative) 왼쪽 여백 가운데에 놓인다. 화면 낭독기에는 쓰는 곳이 글로 알린다 */
export function NewArticleDot() {
  return (
    <span
      aria-hidden
      className="absolute -left-[13px] top-1/2 size-2 -translate-y-1/2 rounded-full bg-accent forced-colors:bg-[Highlight]"
    />
  );
}

function NewsTitleRow({
  item: n,
  timeOnly,
  highlight,
}: {
  item: NewsTitleItem;
  timeOnly: boolean;
  highlight: string | null;
}) {
  const content = (
    // 화면 낭독기는 제목부터 읽고(글 순서), 눈에는 출처 줄이 위에 보인다(flex-col-reverse)
    <span className="@container relative flex min-w-0 flex-1 flex-col-reverse">
      {/* 새 기사: 줄 왼쪽 여백(카드 안쪽 16px)에 파란 점 하나. 메일·RSS 앱(애플 메일, NetNewsWire)의 안 읽음 점과 같은 자리이고,
          위 선수 알약의 새 기사 점과 같은 색이다. 글자 '새'는 출처 줄을 붐비게 하고 다른 앱에 없는 표시였다(사용자 12-13, 이슈 #578).
          출처 줄 옆이 아니라 글 칸 가운데에 둔다: 출처 줄 맨 앞 이적 소식 점(● 계약)과 나란히 '●●'로 붙어 보였다 */}
      {n.isNew && <NewArticleDot />}
      {/* 제목은 두 줄까지. 글자 칸이 11rem보다 좁으면(큰 글씨, 아주 좁은 칸) 두 줄에 몇 낱말밖에 안 들어가 네 줄까지(이슈 #264).
          보통 크기에서 걸리는 칸은 320px 휴대폰(약 10.25rem)과 640~675px 창의 두 칸 홈 카드(약 9.9rem)뿐이다. 운영에서 그 폭은
          제목이 모두 두 줄에서 잘렸고(640px 홈 8건 중 8건, 320px 뉴스 20건 중 20건), 네 줄이면 2건·9건만 잘린다(11-17 측정).
          360px 이상 휴대폰·768px·PC는 걸리지 않는다 */}
      {/* 번역 전 영어 기사 제목은 화면 낭독기가 영어로 읽게 lang="en"(titleLang) */}
      <span
        lang={titleLang(n.titleKo ?? n.title)}
        className="mt-0.5 line-clamp-2 text-summary group-hover:underline @max-[11rem]:line-clamp-4"
      >
        <Highlighted text={n.titleKo ?? n.title} word={highlight} />
      </span>
      {/* 출처 줄은 한 줄로 둔다. 좁으면 누구·언론사만 '…'으로 줄이고 '외 N곳'과 날짜는 남긴다.
          글자 칸이 11rem보다 좁으면(큰 글씨, 아주 좁은 휴대폰) 날짜도 한 줄에 못 들어가 줄 밖으로 나갔다. 그때만 보통 글처럼
          흘려 넘치는 곳에서 다음 줄로 내린다(이슈 #264) */}
      <span className="flex min-w-0 whitespace-nowrap text-caption text-muted tabular-nums @max-[11rem]:block @max-[11rem]:whitespace-normal">
        {/* 새 기사는 화면 낭독기에 글로(눈에는 줄 왼쪽 파란 점, 위 content 맨 앞) */}
        {n.isNew && <span className="sr-only">새 기사, </span>}
        {/* 이적 소식 종류: 홈 이적 소식 카드와 같은 점 + 글자(알약 아님, 이슈 #565). 언론사보다 앞이라 좁으면 언론사가 줄어든다 */}
        {n.moveKind && isKnownMoveKind(n.moveKind) && (
          <span className="shrink-0 whitespace-nowrap font-semibold text-foreground">
            <span aria-hidden className={`mr-1.5 inline-block size-[7px] rounded-full align-middle ${MOVE_DOT[n.moveKind]}`} />
            {MOVE_LABEL[n.moveKind]}
            <span aria-hidden>{"\u00a0·\u00a0"}</span>
            <span className="sr-only">, </span>
          </span>
        )}
        {/* 누구와 언론사는 따로 줄인다. 한 칸이면 '● 트레이드설' 뒤에 긴 '이정후·김혜성·김하성'이 오면 언론사가 통째로 '…'에
            묻혔다(#565 리뷰). 누구가 세 배 빨리 줄고, 언론사는 2em(한 글자 + '…')을 남긴다. 누구는 1.5em까지 줄어
            ('● 트레이드설 · 세 명 · 언론사 외 2곳'도 375px 한 줄에 든다) */}
        {n.who && (
          <>
            <span className="min-w-[1.5em] shrink-[3] truncate @max-[11rem]:whitespace-normal">{n.who}</span>
            <span className="shrink-0">{" · "}</span>
          </>
        )}
        <span className="min-w-[2em] truncate @max-[11rem]:whitespace-normal">{n.publisher}</span>
        {/* 언론사만 다른 같은 기사는 서버가 한 줄로 묶었다. 같은 글을 실은 다른 언론사 수만 보인다
            (이름은 PC에서 마우스를 올리면 보이고, 마우스를 못 쓰는 화면 낭독기에는 읽어 준다) */}
        {/* 조각 사이 간격: 한 줄(flex)일 때는 왼쪽 여백(공백만 있는 글은 flex에서 사라진다), 흘릴 때(block)는 그 자리의 보통
            공백이 간격이자 줄바꿈 자리다. '외 N곳'과 '·날짜'는 각각 한 덩어리로 다음 줄에 넘어가고, 긴 날짜만 '11월'/'17일(화)'
            사이에서 갈린다(전에는 '·'만 윗줄에 남거나 날짜가 언론사 이름에 붙어 '17'이 갈렸다) */}
        {n.alsoBy.length > 0 && (
          <>
            {" "}
            <span
              className="shrink-0 whitespace-nowrap pl-[0.25em] @max-[11rem]:pl-0"
              title={`같은 기사: ${n.alsoBy.join(", ")}`}
            >
              {`외 ${n.alsoBy.length}곳`}
              <span className="sr-only">{`(같은 기사: ${n.alsoBy.join(", ")})`}</span>
            </span>
          </>
        )}{" "}
        <span className="shrink-0 pl-[0.25em] @max-[11rem]:pl-0">
          {/* '·'와 첫 낱말은 한 덩어리로(아이폰은 줄바꿈 없는 공백에서도 줄을 바꿔 '·'만 윗줄에 남았다) */}
          <Words text={`·\u00a0${timeOnly ? formatTimeOn(n.publishedAt, n.day) : formatDate(n.publishedAt)}`} />
        </span>
      </span>
    </span>
  );
  const rowClass = "press-soft group flex items-center gap-3 py-3";
  // 썸네일이 줄 오른쪽 끝을 맡는다(예전 › 자리). 기사 사진이 없거나 안 뜨면 선수 사진, 둘 다 없으면 자리를 두지 않는다
  const thumb = <NewsThumb newsId={n.id} url={n.imageUrl} fallback={n.playerPhotoUrl ?? null} />;

  if (n.id == null) {
    return (
      <a href={n.url} target="_blank" rel="noopener noreferrer" className={rowClass}>
        {content}
        {thumb}
        <span className="text-muted">
          <ExternalLinkIcon />
          <span className="sr-only">(원문, 새 탭에서 열림)</span>
        </span>
      </a>
    );
  }
  return (
    <Link href={`/news/${n.id}`} className={rowClass}>
      {content}
      {thumb}
    </Link>
  );
}
