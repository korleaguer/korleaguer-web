/** 하루치 기사에서 같은 이야기를 따라간 기사 묶음 */
export interface NewsTopic<T> {
  story: string;
  /** 그날 그 이야기 기사(받은 순서 그대로, 두 건 이상) */
  items: T[];
}

/**
 * 하루치 기사를 이야기별로 묶는다(이슈 #698). 그날 기사가 두 건 이상인 이야기만 묶음이 되고, 순서는 가장 최근 기사가 나온 순이다.
 * 이야기가 없거나 그날 혼자인 기사는 rest에 시간순 그대로 남는다
 */
export function groupByStory<T extends { story: string | null }>(items: T[]): { topics: NewsTopic<T>[]; rest: T[] } {
  const byStory = new Map<string, T[]>();
  for (const item of items) {
    if (item.story) byStory.set(item.story, [...(byStory.get(item.story) ?? []), item]);
  }
  const topics = [...byStory].filter(([, same]) => same.length > 1).map(([story, same]) => ({ story, items: same }));
  const grouped = new Set(topics.flatMap((t) => t.items));
  return { topics, rest: items.filter((item) => !grouped.has(item)) };
}

/** 서버가 한 쪽에 싣는 가장 많은 줄 수. 하루 기사가 이보다 많은 날만 쪽 사이에서 나뉜다(korleaguer-server#631) */
const MAX_PAGE = 100;

/**
 * 받아 둔 목록(shown)에 새로 받은 첫 쪽(first)을 얹는다. 첫 쪽은 하루를 통째로 담으므로 첫 쪽이 덮는 날짜는 새 것만 쓰고, 그보다
 * 앞 날짜만 받아 둔 것을 잇는다. 번호만 견줘 합치면 같은 기사 묶음의 대표가 바뀌었을 때(늦게 요약된 사본) 옛 대표가 남아
 * 한 기사가 '기사 2건' 카드가 된다. 첫 쪽이 꽉 찼으면 마지막 날이 잘렸을 수 있어 그날은 받아 둔 줄도 남긴다
 */
export function renewDays<T extends { id: number | null; url: string; day: string }>(first: T[], shown: T[]): T[] {
  const last = first.at(-1)?.day;
  if (last === undefined) return shown;
  const ids = new Set(first.map((n) => n.id ?? n.url));
  const cut = first.length >= MAX_PAGE;
  return [...first, ...shown.filter((n) => n.day < last || (cut && n.day === last && !ids.has(n.id ?? n.url)))];
}

/**
 * 첫 쪽에서 가장 최근 기사가 눈에 보인 선수. 주제 카드는 그날 그 이야기의 가장 최근 기사 한 건만 보여서(PC는 두 건 더), 가려진
 * 기사가 그 선수의 가장 최근 기사면 아직 본 것이 아니다. 기기마다 다르게 세지 않고 가장 적게 보이는 휴대폰을 기준으로 한다
 */
export function playersSeenIn(items: { who: string[]; story: string | null; day: string }[]): string[] {
  const latestShown = new Map<string, boolean>();
  const cards = new Set<string>();
  for (const n of items) {
    const card = n.story && `${n.day} ${n.story}`;
    const shown = !card || !cards.has(card);
    if (card) cards.add(card);
    for (const name of n.who) if (!latestShown.has(name)) latestShown.set(name, shown);
  }
  return [...latestShown].filter(([, shown]) => shown).map(([name]) => name);
}
