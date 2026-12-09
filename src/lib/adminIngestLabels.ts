// 관리자 '수집·데이터' 화면의 이름표. 브라우저 쪽 부품도 쓰므로 서버 전용(lib/adminIngest.ts, next/headers)과 나눠 둔다.
import type { AdminPhoto, MlbAskRow, ServerInfo } from "./adminIngest";

/** MLB 물음 표시 종류(api domain.MlbAsk.Subject) → 화면 이름 */
export const MLB_ASK_SUBJECT: Record<MlbAskRow["subject"], string> = {
  SEASON_DATES: "시즌 날짜",
  LOOK_AHEAD: "앞으로 며칠 일정",
  KOREAN_RECORDS: "한국인 역대 기록",
  KOREAN_RECORDS_FAILED: "한국인 역대 기록 실패",
  LEAGUE_AVERAGE_EMPTY: "리그 평균 빈 값",
  LEAGUE_AVERAGE_FAILED: "리그 평균 실패",
};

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
