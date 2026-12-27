// 관련 기사를 화면에 맞게 고르고 다듬는 함수들(서버·브라우저 어디서나 쓴다).

/** 기사 페이지는 요약이 없을 때 앞부분을 이 글자 수 안에서 문장이 끝나는 곳까지 보인다(피드가 주는 200자 안팎을 거의 다) */
const LEAD_CHARS = 300;

/** 여는·닫는 따옴표 짝이 맞는지(“” 수가 같고 " 수가 짝수) */
function balancedQuotes(s: string): boolean {
  const open = s.match(/“/g)?.length ?? 0;
  const close = s.match(/”/g)?.length ?? 0;
  const straight = s.match(/"/g)?.length ?? 0;
  return open === close && straight % 2 === 0;
}

/**
 * 앞부분 맨 앞의 기자 표시. 둘 다 빼 본다.
 * - 괄호 안에 기자가 있는 꼴: (엑스포츠뉴스 이우진 기자), [OSEN=홍길동 특파원], (홍길동 기자 hong@…)
 * - 통신사 꼴: (서울=연합뉴스) 홍길동 기자 = , 【서울=뉴시스】홍길동 기자 =
 * [기자수첩]·(사진=한화 이글스 제공) 같은 말머리·사진 설명은 남는다.
 */
const BYLINES = [
  /^[(\[［【（][^)\]］】）]{1,40}(?:기자|특파원|통신원)[^)\]］】）]{0,40}[)\]］】）]\s*/,
  /^[(\[［【（][^)\]］】）]{1,20}=[^)\]］】）]{1,20}[)\]］】）]\s*(?:[가-힣A-Za-z]{2,10}\s*){0,3}(?:기자|특파원|통신원)\s*=\s*/,
];

/** 짝이 맞는 문장 끝으로 볼 만큼 짧은 앞부분의 최소 글자 수(이보다 짧게 자르면 LEAD_CHARS 뒤 문장 끝을 쓴다) */
const MIN_LEAD = 40;

/**
 * 기사 앞부분을 카드에 맞게 다듬는다.
 * - 제목과 앞부분이 둘 다 인용구로 시작하면(마이데일리처럼 제목의 인용구로 기사를 여는 경우) 그 인용구 문장은 뺀다.
 *   닫는 따옴표 바로 뒤에 글자가 붙으면(“…”고 말했다) 문장의 일부라 빼지 않는다.
 * - 문장 끝(마침표, 닫는 따옴표까지) 가운데 따옴표 짝이 맞는 곳에서만 자른다(따옴표 안에서 자르지 않게).
 *   LEAD_CHARS 안의 마지막 문장 끝을 쓰고, 그것이 너무 짧거나 없으면 LEAD_CHARS 뒤의 첫 문장 끝을 쓴다.
 *   알맞은 문장 끝이 없으면 그대로 둔다.
 */
export function readableLead(lead: string, title: string): string {
  // 맨 앞 기자 표시: (엑스포츠뉴스 이우진 기자), [OSEN=홍길동 특파원] 등. 언론사는 화면에 따로 보인다
  let text = BYLINES.reduce((s, byline) => s.replace(byline, "").trim(), lead.trim());
  const quote = /^[“"][^”"]{2,120}[”"](?:\s+|$)/.exec(text);
  if (quote && /^[“"]/.test(title.trim()) && text.length > quote[0].length) {
    text = text.slice(quote[0].length).trim();
  }
  if (text.length <= LEAD_CHARS && balancedQuotes(text)) return text;
  const ends: number[] = [];
  for (const m of text.matchAll(/\.[”"]?(?=\s|$)/g)) {
    const end = m.index + m[0].length;
    if (balancedQuotes(text.slice(0, end))) ends.push(end);
  }
  const within = ends.filter((end) => end <= LEAD_CHARS).at(-1);
  if (within !== undefined && within >= MIN_LEAD) return text.slice(0, within);
  const after = ends.find((end) => end > LEAD_CHARS);
  if (after !== undefined) return text.slice(0, after);
  return within !== undefined ? text.slice(0, within) : text;
}

/**
 * 요약(또는 기사 앞부분)을 기사 본문처럼 문장마다 한 단락으로 나눈다. 빈 줄은 뺀다.
 * 요약 모델에 한 줄에 한 문장씩 쓰라고 해도 여러 문장을 한 줄에 붙여 쓰는 일이 많아서(11-12 운영 요약 29건 중 15건)
 * 줄바꿈과 한국어 문장 끝(한글 + 마침표 + 닫는 따옴표가 있으면 그것까지 + 빈칸) 모두에서 나눈다.
 * 그 단락의 따옴표 짝이 맞을 때만 끊어서 인용구 가운데서는 나누지 않는다(“잡겠다. 후회는 없다”고 → 한 단락).
 * 숫자(0.283)·영문 약어(Jr.)는 마침표 앞이 한글이 아니라 나누지 않는다.
 */
export function splitSentences(text: string | null): string[] {
  const sentences: string[] = [];
  for (const line of (text ?? "").split("\n")) {
    let start = 0;
    for (const m of line.matchAll(/[가-힣]\.[”"]?(\s+)/g)) {
      const end = m.index + m[0].length - m[1].length;
      if (!balancedQuotes(line.slice(start, end))) continue;
      sentences.push(line.slice(start, end));
      start = m.index + m[0].length;
    }
    sentences.push(line.slice(start));
  }
  return sentences.map((sentence) => sentence.trim()).filter(Boolean);
}

/** 읽을거리가 많은 쪽: 요약 > 앞부분 > 사진 */
function richness(n: { summary: string | null; lead: string | null; imageUrl: string | null }): number {
  return (n.summary ? 4 : 0) + (n.lead ? 2 : 0) + (n.imageUrl ? 1 : 0);
}

/**
 * 같은 기사(주소)가 여러 선수에게 걸려 있으면 하나만 남긴다. 서버는 선수마다 따로 요약하므로,
 * 한쪽만 요약된 동안에도 요약이 있는 사본을 남긴다.
 */
export function uniqueByUrl<T extends { url: string; summary: string | null; lead: string | null; imageUrl: string | null }>(
  items: T[],
): T[] {
  const byUrl = new Map<string, T>();
  for (const n of items) {
    const kept = byUrl.get(n.url);
    if (!kept || richness(n) > richness(kept)) byUrl.set(n.url, n);
  }
  return [...byUrl.values()];
}

/**
 * 제목의 언어 표시(lang). 영어 제목이면 "en"이라 화면 낭독기가 영어 읽기로 바꿔 읽는다(WCAG 3.1.2, 페이지는 ko).
 * 기사 페이지 원제 줄과 번역 전 영어 기사 제목에 쓴다. 한글이 한 글자라도 있으면 붙이지 않는다(한영이 섞인 국내 기사 제목을
 * 영어로 읽으면 한국어 부분이 엉망이 된다)
 */
export function titleLang(text: string): "en" | undefined {
  return /[A-Za-z]/.test(text) && !/[ᄀ-ᇿ㄰-㆏가-힣]/.test(text) ? "en" : undefined;
}

/**
 * 뉴스 탭 주소. 선수를 주면 그 선수 기사로 거른 화면(/news?player=이정후), 검색어를 주면 그 말로 찾은 화면(&q=FA),
 * 이야기 이름을 주면 그 이야기 기사만 모은 화면(&story=키움 복귀설, 이슈 #678)
 */
export function newsHref(player?: string | null, q?: string | null, story?: string | null): string {
  const params = new URLSearchParams();
  if (player) params.set("player", player);
  if (q) params.set("q", q);
  if (story) params.set("story", story);
  const qs = params.toString();
  return qs ? `/news?${qs}` : "/news";
}

/** 뉴스 탭 검색어 길이 상한(api와 같다) */
export const NEWS_QUERY_MAX = 30;

/** 뉴스 탭 이야기 이름 길이 상한(api와 같다. 이름은 보통 14자까지다) */
export const NEWS_STORY_MAX = 30;
