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
export function groupByStory<T extends { story?: string | null }>(items: T[]): { topics: NewsTopic<T>[]; rest: T[] } {
  const byStory = new Map<string, T[]>();
  for (const item of items) {
    if (item.story) byStory.set(item.story, [...(byStory.get(item.story) ?? []), item]);
  }
  const topics = [...byStory].filter(([, same]) => same.length > 1).map(([story, same]) => ({ story, items: same }));
  const grouped = new Set(topics.flatMap((t) => t.items));
  return { topics, rest: items.filter((item) => !grouped.has(item)) };
}
