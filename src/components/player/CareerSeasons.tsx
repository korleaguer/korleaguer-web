import type { CareerSeason } from "@/lib/api";
import { isHitterSeason } from "@/lib/saber";
import { formatEra, formatInningsOuts, formatRate, formatWar } from "@/lib/format";
import { STEADY_OUTS, STEADY_PA } from "@/lib/seasonStats";
import InfoTip from "@/components/InfoTip";
import ScrollBox from "@/components/ScrollBox";
import Section from "@/components/Section";

function whole(value: number | null): string {
  return value == null ? "-" : String(Math.round(value));
}

/**
 * 표본이 적은 시즌인지: 타자 100타석·투수 30이닝 미만. 시즌 성적의 '참고용' 한 줄(smallSampleNote)과 같은 문턱이다
 * (사용자 결정 4, 전수조사 L320). 타석·이닝을 모르면(옛 api) 흐리게 두지 않는다
 */
function smallSample(s: CareerSeason): boolean {
  return isHitterSeason(s)
    ? s.plateAppearances != null && s.plateAppearances < STEADY_PA
    : s.inningsOuts != null && s.inningsOuts < STEADY_OUTS;
}

/**
 * 선수 화면 '시즌별 기록': MLB 정규시즌 연도별 한 줄(최신부터, korleaguer-server#133).
 * 휴대폰 폭에 맞게 연도 아래 팀을 작게 쓰고, 숫자는 타자 경기·타율·홈런·OPS·wRC+·WAR, 투수 등판·이닝·평균자책점·탈삼진·ERA-·WAR.
 * 표본이 적은 시즌(배지환 2026 메이저 4타석 OPS 1.167, 고우석 2026 4이닝)은 숫자를 흐린 글자로 써서 많이 뛴 시즌과 같은 무게로
 * 읽히지 않게 한다.
 * KBO 기록은 아직 없다(프로필 창의 소속팀 사진, 그것이 없으면 프로필 창의 한국 시절이 대신한다).
 * 선수 페이지는 '시즌별 기록 2024–2026 ›' 한 줄(seasonsRange)을 누르면 여는 창 안에 bare로 그린다(사용자 12-13 시안 '추천대로',
 * 이슈 #564): 제목은 창 머리가 맡고, 제목 옆이던 'MLB 정규시즌'과 ⓘ를 맨 위 한 줄에 둔다.
 */
export default function CareerSeasons({ seasons: all, bare = false }: { seasons: CareerSeason[]; bare?: boolean }) {
  if (all.length === 0) return null;
  // 표 머리가 한 종류라 최신 시즌과 같은 종류(타자·투수) 줄만 둔다(역할이 바뀐 선수의 옛 줄이 다른 머리 아래 들어가지 않게)
  const hitter = isHitterSeason(all[0]);
  const seasons = all.filter((s) => isHitterSeason(s) === hitter);
  const head = hitter ? ["경기", "타율", "홈런", "OPS", "wRC+", "WAR"] : ["등판", "이닝", "평균자책점", "탈삼진", "ERA-", "WAR"];
  const small = seasons.filter(smallSample).map((s) => s.season);
  // '100타석이 안 돼', '30이닝이 안 돼'(문턱은 seasonStats 한 곳)
  const need = hitter ? `${STEADY_PA}타석` : `${STEADY_OUTS / 3}이닝`;
  // 표 머리의 지표 이름이 무엇을 기준으로 한 값인지와 흐린 까닭은 제목 옆 ⓘ 안에(이슈 #327). 이 표는 'MLB 타자 중에서'와 다른 창이라
  // 그쪽 ⓘ의 풀이가 여기서는 보이지 않는다. 낭독기는 흐린 시즌을 아래 표 설명(caption)에서 시즌까지 붙여 읽는다
  const info = (
    <InfoTip
      title="시즌별 기록"
      lines={[
        hitter
          ? "wRC+는 리그 평균 타자를 100으로 놓은 값이에요(112 = 평균보다 12% 잘 침)"
          : "ERA-는 리그 평균을 100으로 놓은 값이고 낮을수록 좋아요",
        "WAR는 대체 선수보다 더 번 승수예요(0이 평균 아님)",
        ...(small.length > 0 ? [`숫자가 흐린 시즌은 ${need}이 안 돼 참고용이에요`] : []),
      ]}
    />
  );
  // 좁은 폰·앱 큰 글씨에서는 표가 카드보다 넓어 이 상자 안에서 가로로 민다. 칸에 링크가 없어 키보드로 밀 수 있게 넘칠 때만
  // Tab이 머문다(ScrollBox). 바깥 section(창 안이면 창)이 이미 '시즌별 기록' 영역이라 같은 이름의 영역(region)을 또 만들지 않고,
  // 넘칠 때 이름 붙은 묶음(group)이 된다
  const table = (
    <ScrollBox labelledBy="seasons-title" className={bare ? "-mx-4 border-y border-line" : "card"}>
      <table className="w-full min-w-[20rem] text-meta tabular-nums">
        {/* 보이는 WAR 풀이는 제목 옆 ⓘ에 있다. 낭독기에는 표에 들어올 때 한 번
            읽는 표 설명으로 붙인다. 'WAR' 열 머리에 넣으면 낭독기가 칸을 옮길 때마다 열 머리를 함께 읽어 시즌 줄마다 되풀이했다.
            흐린 줄도 같다: 낭독기는 흐림을 못 보니 어느 시즌이 참고용인지 여기서 한 번 읽고, 줄(행 머리)마다 붙이지 않는다 */}
        <caption className="sr-only">
          WAR는 대체 선수보다 더 번 승수(0이 평균 아님)
          {small.length > 0 && `. ${small.join(", ")} 시즌은 ${need}이 안 돼 참고용`}
        </caption>
        <thead className="text-caption text-muted">
          <tr className="border-b border-line">
            <th scope="col" className="py-2.5 pl-4 pr-2 text-left font-semibold">
              시즌
            </th>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`py-2.5 text-right font-semibold ${i === head.length - 1 ? "pr-4" : "px-1.5"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {seasons.map((s) => {
            const cells =
              isHitterSeason(s)
                ? [whole(s.games), formatRate(s.avg), whole(s.homeRuns), formatRate(s.ops), whole(s.wrcPlus), formatWar(s.war)]
                : [whole(s.games), formatInningsOuts(s.inningsOuts), formatEra(s.era), whole(s.strikeouts), whole(s.eraMinus), formatWar(s.war)];
            const dim = smallSample(s) ? "text-muted" : "";
            return (
              <tr key={s.season}>
                <th scope="row" className="py-2.5 pl-4 pr-2 text-left font-normal">
                  <span className="block font-bold">{s.season}</span>
                  {s.teamKo && <span className="block max-w-[6.5rem] truncate text-caption text-muted">{s.teamKo}</span>}
                </th>
                {cells.map((c, i) => (
                  <td key={head[i]} className={`py-2.5 text-right ${i === cells.length - 1 ? "pr-4 font-semibold" : "px-1.5"} ${dim}`}>
                    {c}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollBox>
  );
  if (bare) {
    return (
      <div className="pb-3">
        <p id="seasons-title" className="mb-2.5 flex items-center gap-1.5 text-caption text-muted">
          <span className="sr-only">시즌별 기록 </span>
          MLB 정규시즌
          {info}
        </p>
        {table}
      </div>
    );
  }
  return (
    <Section id="seasons-title" title="시즌별 기록" aside="MLB 정규시즌" info={info}>
      {table}
    </Section>
  );
}

/** 선수 페이지 한 줄의 오른쪽 연도: 표에 오르는 시즌(최신 시즌과 같은 종류)의 '2024–2026', 한 시즌이면 '2026' */
export function seasonsRange(all: CareerSeason[]): string {
  const hitter = all.length > 0 && isHitterSeason(all[0]);
  const years = all.filter((s) => isHitterSeason(s) === hitter).map((s) => s.season);
  if (years.length === 0) return "";
  const from = Math.min(...years);
  const to = Math.max(...years);
  return from === to ? `${to}` : `${from}–${to}`;
}
