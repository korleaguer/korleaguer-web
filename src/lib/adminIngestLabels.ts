// 관리자 '수집·데이터' 화면의 이름표. 브라우저 쪽 부품도 쓰므로 서버 전용(lib/adminIngest.ts, next/headers)과 나눠 둔다.
import type { AdminPhoto, MlbAskRow, ServerInfo } from "./adminIngest";

/** 서버 명세의 값 목록에 아직 없을 수 있는 종류. 명세가 따라오면 MlbAskRow["subject"]와 겹칠 뿐이라 그대로 둬도 된다 */
type NewerAskSubject =
  | "STANDINGS"
  | "TEAM_HITTERS"
  | "OPENING_GAMES"
  | "PAST_SEASON_FAILED"
  | "PAST_POSTSEASON_RETRY"
  | "GAME_TRACK_FAILED"
  | "GAME_RECAP_FAILED";

/**
 * MLB 물음 표시 종류(api domain.MlbAsk.Subject) → 화면 이름. 서버가 종류를 더할 때 옛 명세에서도 컴파일되게
 * 새 종류(팀 칸 korleaguer-server#573, 지난 시즌 #594, 공 기록 #601, 경기 하이라이트 #629)는 열쇠에 직접 적는다.
 * 밖에서는 mlbAskName으로만 꺼낸다. 표에서 바로 꺼내면 타입은 string인데 웹이 모르는 종류에서 undefined가 나온다
 */
const MLB_ASK_SUBJECT: Record<MlbAskRow["subject"] | NewerAskSubject, string> = {
  SEASON_DATES: "시즌 날짜",
  LOOK_AHEAD: "앞으로 며칠 일정",
  KOREAN_RECORDS: "한국인 역대 기록",
  KOREAN_RECORDS_FAILED: "한국인 역대 기록 실패",
  LEAGUE_AVERAGE_EMPTY: "리그 평균 빈 값",
  LEAGUE_AVERAGE_FAILED: "리그 평균 실패",
  STANDINGS: "팀 순위표",
  TEAM_HITTERS: "팀 타자 기록",
  OPENING_GAMES: "다음 시즌 개막 일정",
  PAST_SEASON_FAILED: "지난 시즌 기록 실패",
  PAST_POSTSEASON_RETRY: "지난 포스트시즌 다시 묻기",
  GAME_TRACK_FAILED: "지난 경기 공 기록 실패",
  GAME_RECAP_FAILED: "경기 하이라이트 실패",
};

/**
 * 표시 종류의 화면 이름. 웹이 모르는 종류(서버가 먼저 더한 것)는 서버가 준 이름 그대로 보인다.
 * 이름표에서 바로 꺼내면 그런 줄이 이름 없이 나오고 지우기 확인 창에 undefined가 찍힌다(이슈 #656)
 */
export function mlbAskName(subject: string): string {
  return (MLB_ASK_SUBJECT as Record<string, string | undefined>)[subject] ?? subject;
}

/** 사진 상태 → 화면 이름 */
export const PHOTO_STATE: Record<AdminPhoto["state"], string> = {
  MISSING: "못 받음",
  SOURCE_CHANGED: "원본 주소 바뀜",
  STORED: "받음",
};

/** 주기 작업 → 화면 이름 */
export const SCHEDULE_NAME: Record<ServerInfo["schedules"][number]["name"], string> = {
  INGEST: "MLB 기록 수집",
  NEWS: "기사 수집",
  PHOTOS: "사진 받기",
  SESSIONS: "끝난 로그인 정리",
};
