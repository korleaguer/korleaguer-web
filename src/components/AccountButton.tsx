// 머리글 오른쪽 사람 원. 로그인 전에는 누르면 로그인 창, 로그인 뒤에는 원 안에 공급자 표시가 붙고 누르면 계정 창(12-08 로그인 1안).
// 로그인 상태와 내 선수 수를 서버에서 읽어 창 부품(AccountMenu)에 넘긴다. 사람마다 달라 머리글의 Suspense 안에 둔다.
// 앱(웹뷰) 안에서는 숨긴다: 구글은 웹뷰 안 로그인을 막고, 앱은 아직 기기 로그인 창을 열지 못한다.
import { readAccount } from "@/lib/account";
import { readMyPlayers } from "@/lib/myPlayers";
import AccountMenu from "./AccountMenu";

export default async function AccountButton() {
  const [account, mine] = await Promise.all([readAccount(), readMyPlayers()]);
  // api에 닿지 못하면 로그인했는지 모른다. 로그인 창을 열면 이미 로그인한 사람이 다시 로그인하게 되니 원을 두지 않는다
  if (account.state === "error") return null;
  return <AccountMenu provider={account.state === "in" ? account.provider : null} count={mine.length} />;
}

/** 로그인 상태를 읽는 동안 같은 자리를 비워 둔다. 로그인 전·뒤 모양이 달라(PC는 '로그인' 글자) 틀린 모양이 잠깐 보이지 않게 비운다 */
export function AccountButtonFallback() {
  return <span aria-hidden className="-mr-[6px] size-[44px] shrink-0 in-app:hidden" />;
}
