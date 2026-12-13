import Chevron from "@/components/Chevron";
import Section from "@/components/Section";
import SheetOpener from "@/components/SheetOpener";
import type { PlayerResponse } from "@/lib/api";
import { formatDate, formatUsDate } from "@/lib/format";
import { teamLogoUrlById } from "@/lib/teams";

type Team = NonNullable<PlayerResponse["team"]>;

/**
 * 선수 페이지 '팀' 칸(사용자 12-13 "선수 페이지에 팀 칸", 시안 T1, 이슈 #616). 소속 MLB 구단의 시즌 승패·지구 순위, 그 팀 타자
 * 중 이 선수의 순위, 다음 경기(비시즌이면 다음 시즌 첫 경기)를 한 카드에 둔다. 팀 줄을 누르면 지구 순위표 창을 연다.
 * 값은 서버가 수집해 둔 것이고(korleaguer-server#575), 소속이 없거나 끝났으면(FA·국내 복귀) 칸을 그리지 않는다
 */
export default function PlayerTeam({ id, team }: { id: string; team: Team }) {
  const standing = team.standing;
  const record = standing ? standingLine(team.season, standing, team.lastTen.length > 0) : null;
  const head = (
    <>
      <Logo teamId={team.teamId} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block text-heading">{team.teamKo}</span>
        {record && <span className="block text-meta text-muted tabular-nums">{record}</span>}
      </span>
    </>
  );
  return (
    <Section id={id} title="팀">
      <div className="card divide-y divide-line overflow-hidden">
        {standing && team.division.length > 0 ? (
          <SheetOpener
            stateKey="player-team"
            sheetTitle={team.teamKo}
            className="press-soft flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left"
            label={
              <>
                {head}
                <Chevron />
              </>
            }
          >
            <Standings team={team} />
          </SheetOpener>
        ) : (
          <div className="flex min-h-14 items-center gap-3 px-4 py-3">{head}</div>
        )}
        {team.ranks ? (
          <Ranks ranks={team.ranks} />
        ) : (
          team.joined && (
            <p className="px-4 py-3 text-meta text-muted">
              {team.teamKo} 경기 기록 없음 · {formatUsDate(team.joined.date).replace(/\(.*\)$/, "")} {team.joined.kindKo}
            </p>
          )
        )}
        {(team.nextGame || team.lastTen.length > 0) && <NextGame team={team} />}
      </div>
    </Section>
  );
}

function Logo({ teamId, size }: { teamId: number; size: number }) {
  const src = teamLogoUrlById(teamId);
  return (
    <span className="inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- MLB 로고 SVG는 다른 곳(경기 카드)과 같이 그대로 쓴다 */}
      {src && <img src={src} alt="" width={size} height={size} className="size-full object-contain" />}
    </span>
  );
}

// "2026 65승 97패 · 서부 4위". 시즌 중이면 연도 대신 1위와의 차를 붙인다: "51승 72패 · 서부 4위 · 1위와 22.5경기 차"
function standingLine(season: number, s: NonNullable<Team["standing"]>, inSeason: boolean): string {
  const division = s.divisionKo ? s.divisionKo.split(" ").at(-1) : null;
  const rank = division && s.divisionRank != null ? ` · ${division} ${s.divisionRank}위` : "";
  const behind = inSeason && s.gamesBack > 0 ? ` · 1위와 ${gamesBack(s.gamesBack)}경기 차` : "";
  return `${inSeason ? "" : `${season} `}${s.wins}승 ${s.losses}패${rank}${behind}`;
}

function gamesBack(value: number): string {
  return value === 0 ? "-" : Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function Ranks({ ranks }: { ranks: NonNullable<Team["ranks"]> }) {
  const cells: [string, { value: number; rank: number }][] = [
    ["경기", ranks.games],
    ["안타", ranks.hits],
    ["홈런", ranks.homeRuns],
    ["도루", ranks.stolenBases],
  ];
  return (
    <div className="px-4 py-3">
      <p className="mb-1.5 text-label">
        팀 안에서 <span className="text-meta font-normal text-muted">· 타자 {ranks.hitters}명 중</span>
      </p>
      <dl className="grid grid-cols-4 gap-2">
        {cells.map(([name, cell]) => (
          <div key={name} className="min-w-0">
            <dt className="text-caption text-muted">{name}</dt>
            <dd className="tabular-nums">
              <span className="text-stat">{cell.rank}위</span> <span className="text-meta text-muted">{cell.value}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function NextGame({ team }: { team: Team }) {
  const next = team.nextGame;
  const wins = team.lastTen.filter((r) => r === "W").length;
  const losses = team.lastTen.filter((r) => r === "L").length;
  return (
    <div className="px-4 py-3">
      {next && (
        <p className="text-meta">
          <span className="text-muted">{next.season > team.season ? `${next.season} 첫 경기` : "다음 경기"} · </span>
          {formatDate(next.startTime)} {next.opponentKo ?? next.opponentAbbr ?? ""}전 · {next.home ? "홈" : "원정"}
        </p>
      )}
      {team.lastTen.length > 0 && (
        <p className={`flex items-center gap-1 ${next ? "mt-1.5" : ""}`}>
          {/* 점은 꾸밈이고 뜻은 옆 글자가 말한다. 승은 파랑으로 채우고 패는 테두리만(빨강으로 칠하지 않는다, §4) */}
          {team.lastTen.map((r, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`size-2.5 rounded-full ${r === "W" ? "bg-accent" : "ring-[1.5px] ring-muted ring-inset"}`}
            />
          ))}
          <span className="ml-1.5 text-meta text-muted tabular-nums">
            최근 {team.lastTen.length}경기 {wins}승 {losses}패
          </span>
        </p>
      )}
    </div>
  );
}

// 창 몸: 지구 순위표와 와일드카드 한 줄
function Standings({ team }: { team: Team }) {
  const s = team.standing;
  const wild = s?.wildCardGamesBack;
  return (
    <div className="pb-2">
      <p className="pb-1 text-caption text-muted">{s?.divisionKo ?? "지구"} · 승–패 · 1위와 차</p>
      <ol className="divide-y divide-line">
        {team.division.map((row) => (
          <li
            key={row.teamId}
            aria-current={row.mine ? "true" : undefined}
            className={`flex min-h-11 items-center gap-3 py-2.5 ${row.mine ? "font-extrabold" : ""}`}
          >
            <span className="w-4 text-meta font-normal text-muted tabular-nums">{row.rank ?? ""}</span>
            <Logo teamId={row.teamId} size={22} />
            <span className="min-w-0 flex-1">{row.teamKo ?? row.teamAbbr}</span>
            <span className="tabular-nums">
              {row.wins}–{row.losses}
            </span>
            <span className="w-10 text-right text-meta font-normal text-muted tabular-nums">{gamesBack(row.gamesBack)}</span>
          </li>
        ))}
      </ol>
      {wild != null && (
        <p className="pt-3 text-meta text-muted tabular-nums">
          {wild > 0
            ? `와일드카드 · 마지막 자리와 ${gamesBack(wild)}경기 차`
            : wild < 0
              ? `와일드카드 ${s?.wildCardRank}위 · 마지막 자리보다 ${gamesBack(-wild)}경기 앞섬`
              : `와일드카드 ${s?.wildCardRank}위 · 마지막 자리`}
        </p>
      )}
    </div>
  );
}
