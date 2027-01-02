import type { ReactNode } from "react";
import type { PlayerDetail } from "@/lib/api";
import { formatAge, formatBirthDate, formatBody, formatSummary, teamLabel, teamPrefix } from "@/lib/format";
import { careerPhotoFrame } from "@/lib/photo";
import { OG_VERSION } from "@/lib/share";
import { kboTeamColor, teamColor } from "@/lib/teams";
import ExternalLinkIcon from "@/components/ExternalLinkIcon";
import LevelChip from "@/components/LevelChip";
import PlayerSubline from "@/components/PlayerSubline";
import TeamName from "@/components/TeamName";
import MyPlayerToggle from "@/components/MyPlayerToggle";
import PlayerShare from "@/components/player/PlayerShare";
import PhotoStage, { ShotCircle, type Shot } from "@/components/player/PhotoStage";
import SheetOpener from "@/components/SheetOpener";
import Words from "@/components/Words";

/**
 * 선수 페이지 머리 카드. 위쪽 팀 색 띠에 흰 테두리 원형 사진이 걸치고, 아래에 이름 · 영문 이름 · 기본 정보 한 줄.
 * 사진 오른쪽에 '내 선수' 넣기 버튼. 띠 색은 globals.css의 .team-band가 정한다(다크 모드에서는 어두운 팀 색을 밝힌다).
 * 기본 정보 아래 '프로필 · 소속팀 사진 ›' 한 줄을 누르면 창(PlayerProfile)에 선수 정보와 과거 소속팀(KBO) 시절 사진이 있다.
 * 예전에는 선수 정보 줄과 소속팀 사진 알약이 머리 카드에 펼쳐져 있어 첫 화면이 머리 카드와 시즌 숫자로 끝났다(사용자 12-13 시안
 * '추천대로', 이슈 #564). 과거 소속팀 사진은 api가 MLB 사진과 같은 틀(배경 없음, 같은 얼굴 크기)로 맞춘 편집본이다.
 */
export default function PlayerHeader({ player, isMine }: { player: PlayerDetail; isMine: boolean }) {
  const now: Shot = {
    key: "now",
    // FA·국내 복귀면 마지막 MLB 팀 사진이라 '전 미네소타'(기본 정보 줄과 같은 규칙). 그냥 '미네소타'면 지금 소속처럼 읽혔다
    label: teamLabel(player) ?? "지금",
    years: null,
    photoUrl: player.photoUrl,
    color: teamColor(player.teamAbbr),
    frame: "silo",
  };
  // 오래된 팀 → 지금 팀
  const shots: Shot[] = [
    ...player.careerPhotos.map((c, i) => ({
      key: `past-${i}`,
      label: c.teamKo,
      years: c.years,
      photoUrl: c.photoUrl,
      color: kboTeamColor(c.teamKo),
      frame: careerPhotoFrame(c.photoUrl),
    })),
    now,
  ];
  const facts = playerFacts(player);
  const photos = shots.length > 1;
  // 창에 넣을 것이 없으면(정보·공식 페이지·과거 사진 모두 없음) 줄을 두지 않는다
  const profile = facts.length > 0 || Boolean(player.mlbUrl);
  const title = profile && photos ? "프로필 · 소속팀 사진" : photos ? "소속팀 사진" : "프로필";

  return (
    <section aria-labelledby="player-name" className="card overflow-hidden">
      <PhotoStage
        nameKo={player.nameKo}
        shot={now}
        toggle={
          // 큰 글씨 2배에서는 둘이 한 줄에 들어가지 않는다. 공유 단추가 카드 밖으로 잘리지 않게 아래 줄로 내린다(이슈 #683)
          <div className="flex flex-wrap items-center gap-2">
            <MyPlayerToggle playerId={player.id} nameKo={player.nameKo} initialOn={isMine} />
            <PlayerShare playerId={player.id} nameKo={player.nameKo} version={OG_VERSION} />
          </div>
        }
      >
        <h1 id="player-name" className="mt-2 text-display">
          {player.nameKo}
        </h1>
        <PlayerSubline player={player} className="mt-0.5" />
        <PlayerBasics player={player} className="mt-2" />
        {(profile || photos) && (
          <SheetOpener
            stateKey="player-profile"
            sheetTitle={title}
            className="press mt-1 -mb-2 inline-flex min-h-11 items-center gap-1 text-label font-semibold text-accent-ink"
            label={
              <>
                {title}
                <svg aria-hidden viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 3.5 10.5 8 6 12.5" />
                </svg>
              </>
            }
          >
            <PlayerProfile player={player} facts={facts} shots={photos ? shots : []} />
          </SheetOpener>
        )}
      </PhotoStage>
    </section>
  );
}

/**
 * 이름 아래 기본 정보 한 줄: '메이저 · (로고) 샌프란시스코 · 우익수 · 만 28세'.
 * 예전에는 정보 알약이었는데, 바로 옆 '소속팀 사진'·'내 선수' 알약(누르는 것)과 모양이 같아 눌릴 것처럼 보였다.
 * 알약은 누르는 것과 드문 상태에만 쓴다(사용자 규칙 11-17 '알약은 아껴 쓰기'). 그래서 글자로 두고, 드문 상태(FA·국내 복귀)만
 * 알약으로 줄 맨 앞에 남긴다('[FA] 전 애틀랜타 · 유격수 · 만 31세'). 글자색은 예전 알약 글자와 같은 neutral-pill-fg라
 * 아래 흐린 선수 정보 줄(PlayerFacts)보다 한 단계 진하다. 값이 없는 항목은 빼고, 하나도 없으면 그리지 않는다.
 * 항목은 쪼개지 않고 좁으면 항목 사이에서 줄을 바꾼다(마이너 팀 이름은 길어서 '마이너'와 따로 둔다: 'Indianapolis Indians').
 */
function PlayerBasics({ player, className }: { player: PlayerDetail; className: string }) {
  // 드문 상태 알약을 그릴지는 LevelChip과 같은 조건(국내 복귀 팀 이름이 있거나 FA)으로 정한다
  const rare = player.freeAgent || Boolean(player.returnedKo);
  const items: { key: string; node: ReactNode }[] = [];
  if (!rare && player.level === "MLB") items.push({ key: "level", node: "메이저" });
  if (!rare && player.level === "MINORS") {
    items.push({ key: "level", node: "마이너" });
    if (player.levelTeam) items.push({ key: "levelTeam", node: player.levelTeam });
  }
  if (player.teamKo) {
    items.push({
      key: "team",
      node: <TeamName teamKo={player.teamKo} teamAbbr={player.teamAbbr} prefix={teamPrefix(player)} />,
    });
  }
  if (player.positionKo) items.push({ key: "position", node: player.positionKo });
  const age = formatAge(player.age);
  if (age) items.push({ key: "age", node: age });
  if (!rare && items.length === 0) return null;

  return (
    <ul className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-meta text-neutral-pill-fg ${className}`}>
      {rare && <LevelChip player={player} as="li" className="mr-0.5" />}
      {items.map((item, i) => (
        <li key={item.key} className="inline-flex items-center gap-x-1.5 whitespace-nowrap tabular-nums">
          {i > 0 && (
            <span aria-hidden className="text-muted">
              ·
            </span>
          )}
          {item.node}
        </li>
      ))}
    </ul>
  );
}

interface Fact {
  key: string;
  label: string;
  text: string;
}

/**
 * 프로필 창의 선수 정보: 투타 · 키·몸무게 · 생년월일 · MLB 데뷔. 소속팀·포지션·나이는 머리 카드 기본 정보 줄에 있어 뺀다.
 * 한국 시절은 소속팀 사진(키움 히어로즈 2017–2023)과 겹쳐서, 과거 사진이 없는 선수('KBO 경력 없음 (고교 졸업 후 미국 진출)')만
 * 쓴다. 영문 출생지는 뺐다. 값이 없는 항목은 뺀다
 */
function playerFacts(player: PlayerDetail): Fact[] {
  const birth = formatBirthDate(player.birthDate);
  const body = formatBody(player.heightCm, player.weightKg);
  const facts: Fact[] = [];
  if (player.batsThrowsKo) facts.push({ key: "bt", label: "투타", text: player.batsThrowsKo });
  if (body) facts.push({ key: "body", label: "키·몸무게", text: body });
  if (birth) facts.push({ key: "birth", label: "생년월일", text: birth });
  if (player.debutYear != null) facts.push({ key: "debut", label: "MLB 데뷔", text: `${player.debutYear}` });
  if (player.careerKo && player.careerPhotos.length === 0) {
    facts.push({ key: "career", label: "한국 시절", text: formatSummary(player.careerKo) });
  }
  return facts;
}

/**
 * '프로필 · 소속팀 사진' 창 몸: 선수 정보 표 · MLB 공식 페이지 링크 · 소속팀 사진(오래된 팀 → 지금 팀, 사진 원 + 팀 색 점 · 팀 이름 · 연도).
 * 사진은 한 번에 모두 보여 줘서 넘겨 볼 조작(예전 라디오 알약)이 필요 없다
 */
function PlayerProfile({ player, facts, shots }: { player: PlayerDetail; facts: Fact[]; shots: Shot[] }) {
  const above = facts.length > 0 || Boolean(player.mlbUrl);
  return (
    <div className="pb-3">
      {facts.length > 0 && (
        <dl className="divide-y divide-line">
          {facts.map((f) => (
            <div key={f.key} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="shrink-0 text-body text-muted">{f.label}</dt>
              <dd className="text-right text-body font-semibold tabular-nums">
                <Words text={f.text} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {player.mlbUrl && (
        <a
          href={player.mlbUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="press inline-flex min-h-11 items-center gap-0.5 text-label font-semibold text-accent-ink hover:underline"
        >
          MLB 공식 페이지
          <ExternalLinkIcon />
          <span className="sr-only"> (새 탭에서 열림)</span>
        </a>
      )}
      {shots.length > 0 && (
        // 정보가 없으면 창 제목이 '소속팀 사진'이라 같은 제목을 또 달지 않는다
        <section aria-labelledby={above ? "profile-photos-title" : undefined} className={above ? "mt-4 border-t border-line pt-4" : "pt-1"}>
          {above && (
            <h3 id="profile-photos-title" className="mb-3 text-heading">
              소속팀 사진
            </h3>
          )}
          <ul className="flex flex-wrap gap-x-5 gap-y-4">
            {shots.map((s) => (
              <li key={s.key} className="w-24">
                <ShotCircle nameKo={player.nameKo} shot={s} decorative />
                <p className="mt-2 flex items-start gap-1.5 text-label font-semibold">
                  <span aria-hidden className="mt-[0.4em] size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                  <Words text={s.label} />
                </p>
                {s.years && <p className="pl-3.5 text-caption text-muted tabular-nums">{s.years}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
