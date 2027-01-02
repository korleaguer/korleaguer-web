import Link from "next/link";
import { formatTimeOn } from "@/lib/format";
import { newsHref, titleLang } from "@/lib/news";
import { groupByStory, type NewsTopic } from "@/lib/newsTopics";
import LinkArrow from "@/components/LinkArrow";
import NewsTitleList, { NewArticleDot, withoutRepeatedPhotos, type NewsTitleItem } from "@/components/NewsTitleList";

type DayItem = NewsTitleItem & { story: string | null };

/** PC에서 주제 카드 오른쪽에 더 보이는 제목 수. 왼쪽 기사 한 줄과 같은 높이에 들어가는 만큼이다 */
const MORE_TITLES = 2;

/**
 * 뉴스 탭의 하루치 기사(사용자 2027-01-02 뉴스 1안, 이슈 #698). 그날 기사가 두 건 이상인 이야기는 카드 하나로 묶고, 안 묶인 기사는
 * 그날 맨 아래 '그 밖의 소식' 카드 하나에 모은다. 묶을 이야기가 없는 날은 제목 없는 카드 하나에 시간순으로 둔다.
 * 기사 수는 그날 것만 센다. 서버가 하루를 쪽 사이에서 가르지 않아(korleaguer-server#631) 받은 기사만 세어도 맞다
 */
export default function NewsDay({
  items,
  player,
  onOpenTopic,
}: {
  items: DayItem[];
  player: string | null;
  /** 주제 카드를 눌러 이 화면에서 옮겨 갈 때 부른다(새 탭으로 열 때는 부르지 않는다) */
  onOpenTopic: () => void;
}) {
  const { topics, rest } = groupByStory(items);
  if (topics.length === 0) return <FlatNewsDay items={items} />;
  // 같은 기사 사진은 그날 한 번만 쓴다. 카드가 나뉘어도 위아래로 붙어 보여서, 눈에 보이는 순서(주제마다 첫 기사 → 나머지)로 거른다
  const shown = withoutRepeatedPhotos([...topics.map((t) => t.items[0]), ...rest]);
  return (
    <div className="space-y-2.5">
      {topics.map((t, i) => (
        <TopicCard key={t.story} topic={t} lead={shown[i]} player={player} onOpen={onOpenTopic} />
      ))}
      {rest.length > 0 && (
        <div className="card px-4 py-1">
          <h3 className="pt-3 text-heading">그 밖의 소식</h3>
          <NewsTitleList items={shown.slice(topics.length)} timeOnly />
        </div>
      )}
    </div>
  );
}

/** 묶지 않은 하루: 카드 하나에 시간순. 검색어나 이야기로 거른 목록도 이 모양이다 */
export function FlatNewsDay({ items, highlight = null }: { items: NewsTitleItem[]; highlight?: string | null }) {
  return (
    <div className="card px-4 py-1">
      <NewsTitleList items={items} timeOnly highlight={highlight} />
    </div>
  );
}

/**
 * 주제 카드: 큰 이야기 이름과 '기사 N건 ›'(누르면 그 이야기 기사만 모은 목록) / 가장 최근 기사 한 줄. 휴대폰에서는 기사가 몇 건이든 높이가 같다.
 * PC는 오른쪽에 그다음 제목을 두 개까지 더 보인다
 */
function TopicCard({
  topic,
  lead,
  player,
  onOpen,
}: {
  topic: NewsTopic<DayItem>;
  lead: DayItem;
  player: string | null;
  onOpen: () => void;
}) {
  const more = topic.items.slice(1).filter((n) => n.id != null).slice(0, MORE_TITLES);
  return (
    <div className="card px-4 py-1">
      <h3>
        {/* 앱에서도 기록을 쌓는다. 알약은 지금 목록을 거르는 것이라 쌓지 않지만, 이 줄은 목록 가운데서 안으로 들어가는 것이라
            뒤로 가면 이 목록으로 돌아와야 한다 */}
        <Link
          href={newsHref(player, null, topic.story)}
          onNavigate={onOpen}
          className="press-soft group flex min-h-[max(2.75rem,44px)] flex-wrap items-center justify-between gap-x-2 py-1.5"
        >
          <span className="text-heading group-hover:underline">{topic.story}</span>{" "}
          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-label text-accent-ink tabular-nums">
            {`기사 ${topic.items.length}건`}
            <LinkArrow />
          </span>
        </Link>
      </h3>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-x-6">
        {/* 이름 줄이 누름 영역 44px만큼 높아 기사 줄 위 여백을 줄인다 */}
        <div className="[&_li>a]:pt-1">
          <NewsTitleList items={[lead]} timeOnly />
        </div>
        {more.length > 0 && (
          <ul className="mb-1 hidden border-l border-line pl-6 lg:block">
            {more.map((n) => (
              <li key={n.id}>
                <Link href={`/news/${n.id}`} className="press-soft group relative flex min-h-11 flex-col justify-center">
                  {n.isNew && <NewArticleDot />}
                  <span lang={titleLang(n.titleKo ?? n.title)} className="block truncate text-meta group-hover:underline">
                    {n.titleKo ?? n.title}
                  </span>
                  <span className="block truncate text-caption text-muted tabular-nums">
                    {n.isNew && <span className="sr-only">새 기사, </span>}
                    {`${n.publisher} · ${formatTimeOn(n.publishedAt, n.day)}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
