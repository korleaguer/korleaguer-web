import Link from "next/link";
import type { NewsPage } from "@/lib/api";
import { newsHref } from "@/lib/news";
import AllNewsLink from "@/components/AllNewsLink";
import LinkArrow from "@/components/LinkArrow";
import NewsTitleList, { withoutRepeatedPhotos } from "@/components/NewsTitleList";
import Section from "@/components/Section";

/** api가 주는 관련 기사 최대 수(korleaguer-server NewsPageFinder.MORE). 이만큼이면 더 지난 기사가 있을 수 있다 */
const MORE_FULL = 5;

/**
 * 기사 페이지 '관련 기사'(같은 선수의 다른 기사). 기사 제목마다 선수 이름이 있어 머리말에는 이름을 붙이지 않고, 홈 카드와 같은 말로
 * 부른다(사용자 11-13).
 * 읽는 기사와 같은 이야기 기사가 두 건 이상이면 뉴스 목록의 주제 카드처럼 카드 하나로 묶고, 나머지는 '다른 소식'에 둔다. 전에는
 * 트레이드설이 몰린 날 다섯 건 중 네 건이 같은 소식이었다. 묶은 카드에도 가장 최근 기사 한 건은 바로 열 수 있게 둔다. 이름과
 * '전체 보기'만 두면 기사를 읽기까지 한 단계가 늘어난다(사용자 2027-01-03)
 */
export default function RelatedNews({ news }: { news: NewsPage }) {
  const same = news.story ? news.more.filter((n) => n.story === news.story) : [];
  const grouped = same.length > 1;
  const lead = grouped ? same.slice(0, 1) : [];
  const rest = grouped ? news.more.filter((n) => !same.includes(n)) : news.more;
  // 같은 선수라 썸네일이 안 뜨면 이 선수 사진으로 바꾼다. 같은 기사 사진은 카드가 나뉘어도 한 번만 쓴다
  const items = withoutRepeatedPhotos([...lead, ...rest].map((n) => ({ ...n, playerPhotoUrl: news.playerPhotoUrl })));
  // 더 지난 기사는 뉴스 탭에서 이 선수로 걸러 본다(이슈 #206). 관련 기사가 꽉 찼을(5건) 때만: 덜 찼으면 이미 다 보인다
  const all = news.more.length >= MORE_FULL && (
    <AllNewsLink player={news.player} named className="border-t border-line py-2.5" />
  );
  return (
    <Section title="관련 기사" id="more-news">
      {!grouped ? (
        <div className="card px-4">
          <NewsTitleList items={items} />
          {all}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="card px-4 py-1">
            <h3>
              <Link
                href={newsHref(news.player, null, news.story)}
                className="press-soft group flex min-h-[max(2.75rem,44px)] flex-wrap items-center justify-between gap-x-2 py-1.5"
              >
                <span className="text-heading group-hover:underline">{news.story}</span>{" "}
                <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-label text-accent-ink">
                  전체 보기
                  <LinkArrow />
                </span>
              </Link>
            </h3>
            {/* 이름 줄이 누름 영역 44px만큼 높아 기사 줄 위 여백을 줄인다(뉴스 목록 주제 카드와 같다) */}
            <div className="[&_li>a]:pt-1">
              <NewsTitleList items={items.slice(0, 1)} />
            </div>
            {rest.length === 0 && all}
          </div>
          {rest.length > 0 && (
            <div className="card px-4 py-1">
              <h3 className="pt-3 text-heading">다른 소식</h3>
              <NewsTitleList items={items.slice(1)} />
              {all}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
