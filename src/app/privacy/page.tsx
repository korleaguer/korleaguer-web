import type { Metadata } from "next";
import { shareMeta, SITE_NAME } from "@/lib/share";

// 개인정보 처리방침. 로그인 창과 계정 창에서 잇는다. 적은 사실은 korleaguer-server의 회원 표(account, account_player,
// SPRING_SESSION)와 로그인 설정, 서버 접속 기록 보관 기간(deploy/Caddyfile, deploy/README.md)에 맞춘다. 서버가 바뀌면 함께 고친다.
const TITLE = "개인정보 처리방침";
const DESCRIPTION = "KOR Leaguer가 받는 정보와 보관 기간을 적었어요.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...shareMeta(`${TITLE} · ${SITE_NAME}`, DESCRIPTION, "/privacy"),
};

/** 마지막으로 고친 날. 내용을 바꾸면 함께 바꾼다 */
const UPDATED = "2026년 12월 8일";
const ISSUES_URL = "https://github.com/korleaguer/korleaguer-web/issues";

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl rounded-2xl bg-surface px-5 py-6 sm:px-8 sm:py-8">
      <h1 className="text-display">{TITLE}</h1>
      <p className="mt-1 text-meta text-muted">{UPDATED} 고침</p>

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
        <p>다른 기기에서 로그인해도 같은 내 선수를 보여 주는 데만 써요. 광고나 다른 곳에 넘기는 데 쓰지 않아요.</p>
      </Part>

      <Part title="언제 지우나요">
        <ul>
          <li>계정 창에서 탈퇴하면 계정과 내 선수 목록, 모든 기기의 로그인 상태를 바로 지워요.</li>
          <li>카카오로 로그인했다면 탈퇴할 때 카카오와의 연결도 끊어요.</li>
          <li>로그아웃하면 이 브라우저의 로그인 상태만 지워요. 계정은 남아요.</li>
        </ul>
      </Part>

      <Part title="서버 접속 기록">
        <p>
          모든 방문자의 접속 기록(IP 주소, 연 페이지, 시각, 브라우저 종류)이 서버에 남아요. 장애와 공격을 살피는 데만 쓰고 90일
          뒤 지워요.
        </p>
      </Part>

      <Part title="쿠키">
        <ul>
          <li>내 선수: 고른 선수 목록. 1년 동안 남아요</li>
          <li>로그인 상태: 로그인했을 때만. 90일 동안 남아요</li>
          <li>로그인 진행 표시: 로그인하러 갔다 돌아오는 동안만. 10분 뒤 지워져요</li>
        </ul>
      </Part>

      <Part title="문의">
        <p>
          궁금한 점이나 지워 달라는 요청은{" "}
          <a href={ISSUES_URL} className="text-accent-ink underline underline-offset-2">
            GitHub 문의 게시판
          </a>
          에 남겨 주세요. 게시판 글은 누구나 볼 수 있으니 개인정보는 적지 말아 주세요.
        </p>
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
