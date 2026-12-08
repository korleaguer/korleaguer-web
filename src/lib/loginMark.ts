// '방금 로그인하러 감' 표시(쿠키). 로그인 시작 주소(app/auth/login)가 남기고, 공급자에서 돌아오면 브라우저(LoginFinisher)가 보고
// 서버 함수 mergeMyPlayersAfterLogin을 한 번 부른다. 비밀이 아니고 브라우저가 읽어야 해서 HttpOnly가 아니다.
// 브라우저 쪽도 쓰므로 서버 전용 모듈(lib/account.ts)과 따로 둔다.

export const LOGIN_MARK_COOKIE = "kl_login";

/** 공급자 화면에서 이만큼 머물면 표시가 사라진다(돌아와도 합치지 않는다. 다음에 로그인할 때 다시 남는다) */
export const LOGIN_MARK_MAX_AGE = 60 * 10;
