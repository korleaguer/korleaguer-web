import type { Metadata } from "next";
import { canonicalMeta, shareMeta, SITE_NAME } from "@/lib/share";

// 개인정보 처리방침. 로그인 창과 계정 창에서 잇는다. 적은 사실은 korleaguer-server의 회원 표(account, account_player,
// SPRING_SESSION)와 로그인 설정, 서버 접속 기록(deploy/Caddyfile, compose.yaml의 VictoriaLogs 30일), DB 백업 보관(deploy/korleaguer-backup)에
// 맞춘다. 서버가 바뀌면 함께 고친다. 웹 쿠키는 lib/myPlayers.ts, lib/newsSeen.ts, lib/videosSeen.ts, lib/visit.ts, lib/loginMark.ts와 같게 둔다.
const TITLE = "개인정보 처리방침";
const DESCRIPTION = "KOR Leaguer가 받는 정보와 보관 기간을 적었어요.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...canonicalMeta("/privacy"),
  ...shareMeta(`${TITLE} · ${SITE_NAME}`, DESCRIPTION, "/privacy"),
};

/** 시행일. 내용을 바꾸면 함께 바꾼다 */
const EFFECTIVE = "2026년 12월 13일";
/** 개인정보 보호책임자 연락처(12-08 사용자가 로그인 계정 이메일을 공개하기로 고름) */
const CONTACT_EMAIL = "awfjol2008@gmail.com";
const ISSUES_URL = "https://github.com/korleaguer/korleaguer-web/issues";

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl rounded-2xl bg-surface px-5 py-6 sm:px-8 sm:py-8">
      <h1 className="text-display">{TITLE}</h1>
      <p className="mt-1 text-meta text-muted">{EFFECTIVE}부터 시행</p>

      <Part title="로그인하지 않으면">
        <p>회원 정보를 받지 않아요. 고른 내 선수는 이 브라우저 쿠키에만 저장해요. 서버에 따로 저장하지 않아요.</p>
      </Part>

      <Part title="카카오·구글로 로그인하면 저장하는 것">
        <ul>
          <li>카카오·구글이 주는 회원 번호와 어느 쪽으로 로그인했는지</li>
          <li>처음 로그인한 때와 마지막으로 로그인한 때</li>
          <li>계정에 저장한 내 선수 목록(20명까지)</li>
          <li>로그인 상태(세션). 로그인한 뒤 90일 동안 유지돼요</li>
        </ul>
        <p>이름, 이메일, 사진, 전화번호는 받지 않아요.</p>
      </Part>

      <Part title="왜 쓰나요">
        <p>다른 기기에서 로그인해도 같은 내 선수를 보여 주는 데만 써요.</p>
      </Part>

      <Part title="다른 곳에 주거나 맡기지 않아요">
        <p>모은 정보를 다른 회사나 사람에게 주지 않고, 처리를 맡기지도 않아요. 운영자의 서버에서만 다뤄요.</p>
      </Part>

      <Part title="언제 지우나요">
        <ul>
          <li>계정 창에서 탈퇴하면 계정과 내 선수 목록, 모든 기기의 로그인 상태를 바로 지워요.</li>
          <li>카카오로 로그인했다면 탈퇴할 때 카카오와의 연결도 끊어요.</li>
          <li>
            서버 장애에 대비한 백업에는 탈퇴 뒤에도 잠시 남아요. 매일 만드는 백업은 14일 뒤 지워지고, 서버를 바꿀 때 만드는 백업은
            그 뒤 다섯 번 더 바꾸면 지워져요.
          </li>
          <li>로그아웃하면 이 브라우저의 로그인 상태만 지워요. 계정은 남아요.</li>
        </ul>
      </Part>

      <Part title="서버 접속 기록">
        <p>
          모든 방문자의 접속 기록(뒷자리를 가린 IP 주소, 연 페이지, 시각, 브라우저 종류)이 서버에 남아요. 쿠키와 이전 페이지 주소는
          남기지 않아요. 장애와 공격을 살피고 방문 수를 세는 데만 써요. 기록 파일은 90일, 찾아보기용 모음은 30일 뒤 지워요.
        </p>
      </Part>

      <Part title="쿠키">
        <ul>
          <li>내 선수: 고른 선수 목록. 1년 동안 남아요</li>
          <li>뉴스 본 때: 선수마다 뉴스를 마지막으로 본 때. 새 기사 표시에 써요. 1년 동안 남아요</li>
          <li>본 영상: 영상 메뉴에서 본 영상 목록. 안 본 영상을 먼저 보여 주는 데 써요. 1년 동안 남아요</li>
          <li>마지막 방문 때: 이 사이트에 마지막으로 온 때. 홈과 내 선수의 새 기사 수를 세는 데 써요. 1년 동안 남아요</li>
          <li>로그인 상태: 로그인했을 때만. 90일 동안 남아요</li>
          <li>로그인 진행 표시: 로그인하러 갔다 돌아오는 동안만. 10분 뒤 지워져요</li>
        </ul>
      </Part>

      <Part title="내 정보에 대한 권리">
        <p>
          저장한 정보를 보거나 고치거나 지워 달라고 할 수 있어요. 내 선수는 화면에서 바로 고칠 수 있고, 계정은 계정 창에서 탈퇴하면
          바로 지워져요. 그 밖의 요청은 아래 문의처로 보내 주세요.
        </p>
      </Part>

      <Part title="개인정보 보호책임자와 문의">
        <ul>
          <li>보호책임자: 운영자</li>
          <li>
            이메일:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-accent-ink underline underline-offset-2">
              {CONTACT_EMAIL}
            </a>
          </li>
          <li>
            공개 문의:{" "}
            <a href={ISSUES_URL} className="text-accent-ink underline underline-offset-2">
              GitHub 문의 게시판
            </a>
            . 게시판 글은 누구나 볼 수 있으니 개인정보는 이메일로 보내 주세요.
          </li>
        </ul>
      </Part>
    </article>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="text-heading">{title}</h2>
      <div className="mt-2 space-y-2 text-reading [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
    </section>
  );
}
