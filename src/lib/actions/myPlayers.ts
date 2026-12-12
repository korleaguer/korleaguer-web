"use server";

import { cookies } from "next/headers";
import { readAccount, readAccountPlayers, saveAccountPlayers, type Provider } from "@/lib/account";
import { LOGIN_MARK_COOKIE } from "@/lib/loginMark";
import { MY_PLAYERS_MAX, readCookieMyPlayers, writeCookieMyPlayers } from "@/lib/myPlayers";

/** '내 선수' 목록의 한 자리: 번호(0부터)와 바로 앞 선수 id(맨 앞이면 null) */
type Slot = { at: number; after: number | null };

/**
 * 선수를 '내 선수'에 넣거나 뺀다. on=true면 넣고(slot이 있으면 그 자리에, 없으면 맨 뒤에), false면 뺀다.
 * 쿠키를 바꾸면 Next.js가 지금 화면을 서버에서 다시 그린다.
 * 돌려주는 값은 그 선수의 자리: 넣었으면 들어간 자리, 뺐으면 빠지기 전 자리다. '되돌리기'가 이 자리를 slot으로
 * 다시 보내 원래 자리에 넣는다(맨 뒤로 가서 화면·뉴스 선수 순서가 바뀌었다, 11-17 점검).
 * 이미 20명이면 더 넣지 않고 null을 돌려준다.
 */
export async function setMyPlayer(playerId: number, on: boolean, slot?: Slot): Promise<Slot | null> {
  // 서버 함수는 브라우저가 아무 값이나 보낼 수 있으니 id가 양의 정수인지 확인한다.
  if (!Number.isInteger(playerId) || playerId < 1) return null;

  const ids = await currentMyPlayers();
  const index = ids.indexOf(playerId);
  // 이미 그 상태면(다른 탭·기기에서 먼저 바꿈) 바꿀 것은 없지만 쿠키를 지금 목록으로 다시 쓴다. 쿠키를 쓰지 않으면 Next가 화면을
  // 다시 그리지 않아, 누른 별이 옛 모양으로 돌아가고 알림만 떴다(#559). 로그인했으면 쿠키도 계정 목록에 맞춰진다
  if ((on && index >= 0) || (!on && index < 0)) {
    await writeCookieMyPlayers(ids);
    // 이미 없으면 뺄 것이 없다. 되돌리면 맨 뒤에 넣는다
    return slotAt(ids, on ? index : ids.length);
  }
  if (on && ids.length >= MY_PLAYERS_MAX) return null;

  if (!on) {
    await saveMyPlayers(ids.filter((id) => id !== playerId));
    return slotAt(ids, index);
  }
  const to = insertIndex(ids, slot);
  await saveMyPlayers([...ids.slice(0, to), playerId, ...ids.slice(to)]);
  return slotAt(ids, to);
}

/** ids의 index 자리(그 자리 바로 앞 선수와 함께) */
function slotAt(ids: readonly number[], index: number): Slot {
  return { at: index, after: index > 0 ? ids[index - 1] : null };
}

/**
 * 다시 넣을 번호. 바로 앞에 있던 선수가 아직 있으면 그 뒤에 넣는다: 번호만 보면 알림이 떠 있는 10초 사이 순서를 바꾸거나
 * 다른 화면에서 넣고 빼면 다른 자리에 들어갔다(A, B, C에서 B를 빼고 C를 맨 앞으로 옮긴 뒤 되돌리면 C, B, A, 11-18 리뷰).
 * 맨 앞이었거나 앞 선수가 그사이 빠졌으면 번호대로. 자리는 브라우저가 아무 값이나 보낼 수 있어서 정수만 받고 0 ~ 지금 인원으로
 * 자른다. 자리가 없으면(처음 넣기) 맨 뒤
 */
function insertIndex(ids: readonly number[], slot: Slot | undefined): number {
  if (typeof slot !== "object" || slot === null) return ids.length;
  const after = typeof slot.after === "number" && Number.isInteger(slot.after) ? ids.indexOf(slot.after) : -1;
  if (after >= 0) return after + 1;
  return typeof slot.at === "number" && Number.isInteger(slot.at) ? Math.min(Math.max(slot.at, 0), ids.length) : ids.length;
}

/**
 * '내 선수' 화면 순서를 바꾼다. order에 없는 선수(그사이 다른 화면에서 넣은 선수)는 맨 뒤에 남기고,
 * 쿠키에 없는 id는 무시한다. 넣기·빼기는 하지 않는다.
 */
export async function setMyPlayersOrder(order: number[]): Promise<void> {
  // 서버 함수는 브라우저가 아무 값이나 보낼 수 있으니, 지금 목록(로그인했으면 계정, 아니면 쿠키)에 있는 id만 받아들인다.
  if (!Array.isArray(order)) return;
  const ids = await currentMyPlayers();
  const known = new Set(ids);
  const front = [...new Set(order.filter((id) => known.has(id)))];
  const rest = ids.filter((id) => !front.includes(id));
  await saveMyPlayers([...front, ...rest]);
}

/**
 * 바꾸기 전 지금 목록. 로그인했으면 계정 목록(다른 기기에서 바꾼 것까지), 아니면 이 브라우저 쿠키 목록이다.
 * 로그인했는데 계정을 못 읽으면 던진다(화면에 '저장하지 못했어요'). 쿠키 목록으로 계정을 덮으면 다른 기기에서 바꾼 것이 사라진다
 */
async function currentMyPlayers(): Promise<number[]> {
  const account = await readAccountPlayers();
  if (account.state === "error") throw new Error("계정의 내 선수를 읽지 못했어요");
  return account.state === "in" ? account.ids.slice(0, MY_PLAYERS_MAX) : readCookieMyPlayers();
}

/**
 * 목록을 저장한다. 로그인했으면 계정에 저장하고, 쿠키도 계정이 저장한 목록(없는 선수가 빠진 것)으로 맞춘다.
 * 계정 저장이 실패하면 쿠키도 바꾸지 않고 던진다(화면에 '저장하지 못했어요', 다시 하면 된다)
 */
async function saveMyPlayers(ids: number[]): Promise<void> {
  const account = await saveAccountPlayers(ids);
  if (account.state === "error") throw new Error("계정에 내 선수를 저장하지 못했어요");
  await writeCookieMyPlayers(account.state === "in" ? account.ids : ids);
}

/**
 * 공급자에서 로그인하고 돌아온 뒤 한 번(LoginFinisher가 '방금 로그인하러 감' 표시를 보고 부른다).
 * 계정 목록 뒤에 이 브라우저에만 있던 선수를 붙여 계정에 저장하고(20명까지), 쿠키도 그 목록으로 맞춘다.
 * 그 뒤로는 계정 목록이 기준이라, 다른 기기에서 뺀 선수가 이 브라우저 쿠키 때문에 되살아나지 않는다.
 * 표시는 합치기를 끝냈거나 로그인하지 않은 것을 확인했을 때만 지운다(로그인에 실패해 돌아왔으면 합칠 것이 없다).
 * api가 실패하면 표시를 남기고 던져, 다음 화면에서 다시 합친다(표시는 10분 뒤 저절로 사라진다).
 * 로그인한 공급자와 이 브라우저에서 더한 선수 수를 돌려준다(로그인 알림에 쓴다. 로그인하지 않았으면 null)
 */
export async function mergeMyPlayersAfterLogin(): Promise<{ provider: Provider | null; added: number } | null> {
  const jar = await cookies();
  if (!jar.has(LOGIN_MARK_COOKIE)) return null;

  const account = await readAccountPlayers();
  if (account.state === "error") throw new Error("계정의 내 선수를 읽지 못했어요");
  if (account.state === "out") {
    jar.delete(LOGIN_MARK_COOKIE);
    return null;
  }
  const local = await readCookieMyPlayers();
  const extra = local.filter((id) => !account.ids.includes(id));
  const merged = [...account.ids, ...extra].slice(0, MY_PLAYERS_MAX);
  let ids = account.ids;
  if (merged.length > account.ids.length) {
    const saved = await saveAccountPlayers(merged);
    if (saved.state !== "in") throw new Error("계정에 내 선수를 저장하지 못했어요");
    ids = saved.ids;
  }
  await writeCookieMyPlayers(ids);
  jar.delete(LOGIN_MARK_COOKIE);
  const me = await readAccount();
  return { provider: me.state === "in" ? me.provider : null, added: ids.filter((id) => extra.includes(id)).length };
}
