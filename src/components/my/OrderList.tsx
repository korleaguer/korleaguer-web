"use client"; // 끌어서 옮기기(pointer 이벤트)와 버튼·키보드 옮기기가 있어서 클라이언트 컴포넌트다.

import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { setMyPlayersOrder } from "@/lib/actions/myPlayers";
import type { PlayerSummary } from "@/lib/api";
import { haptic } from "@/lib/app";
import { noteMyChange } from "@/lib/appRefresh";
import { callAction } from "@/lib/callAction";
import { moveFocus } from "@/lib/focus";
import { dismissToastOf, type ToastPress } from "@/lib/toast";
import PlayerAvatar from "@/components/PlayerAvatar";
import { toastSaveFailed } from "@/lib/toastSaveFailed";

/** 줄을 옮기는 버튼: 위로·아래로·손잡이(끌기·화살표) */
type Control = "up" | "down" | "handle";

/** 이 목록이 띄우는 저장 실패 알림의 표시(알림 owner). 목록은 내 선수 화면 '선수 고르기' 안에 하나뿐이다 */
const SAVE_FAILED_OWNER = "my-order";

interface Drag {
  id: number;
  /** 목록 위끝에서 잰 포인터 위치(px) */
  y: number;
  /** 잡은 줄 안에서 포인터가 있는 높이(px). 줄이 손가락을 따라오게 한다 */
  grab: number;
  /** 줄 높이(px). 잡을 때 한 번 잰다 */
  row: number;
}

/** 배열에서 from 자리 값을 to 자리로 옮긴 새 배열 */
function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * '내 선수' 화면 순서 목록. 손잡이를 마우스·손가락으로 끌어 위아래로 옮긴다.
 * 끌지 않고도 바꿀 수 있게 줄마다 '위로'·'아래로' 버튼을 둔다(WCAG 2.2 SC 2.5.7, 이슈 #250: 화면 낭독기·스위치·음성 제어).
 * 키보드는 손잡이에 초점을 두고 위·아래 화살표도 된다. 옮기면 쿠키 순서를 바꾸고 카드 순서가 바로 바뀐다.
 * 옮긴 뒤에도 포커스는 옮긴 줄의 같은 버튼에 남는다(줄 순서를 바꾸면 React가 DOM을 옮겨 포커스가 사라질 수 있다).
 * 줄 높이가 모두 같다고 보고(한 줄 48px) 포인터 위치로 들어갈 자리를 정한다.
 * 저장하지 못하면 원래 순서로 돌아가고, 별 저장과 같은 알림 '저장하지 못했어요' + '다시 시도'를 띄운다(save). 그 알림은 다시
 * 옮기거나 이 목록이 사라지면 내린다.
 */
export default function OrderList({ players }: { players: PlayerSummary[] }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const [saved, setSaved] = useOptimistic(players.map((p) => p.id));
  const [, startTransition] = useTransition();
  const [live, setLive] = useState<number[] | null>(null); // 끄는 동안의 순서
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  /** 옮긴 뒤 포커스를 돌려줄 버튼('<선수 번호>-<up|down|handle>')과 그 버튼이 보이게 화면을 움직일지 */
  const refocusRef = useRef<{ key: string; scroll: boolean } | null>(null);
  // 마지막으로 그린 순서. 알림의 '다시 시도'는 저장에 실패한 때 만든 함수라 그때 값을 들고 있어서, 누르는 때의 순서는 여기서 본다
  const savedRef = useRef(saved);
  // 마지막으로 시작한 저장의 번호. 저장이 겹치면 결과는 뒤 저장이 정한다(save)
  const saveSeqRef = useRef(0);
  // 이 목록이 화면에 있나. 저장하는 사이 '선수 고르기'를 닫았으면 실패 알림에 '다시 시도'를 달지 않는다
  const mountedRef = useRef(false);
  const order = live ?? saved;

  useLayoutEffect(() => {
    savedRef.current = saved;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // 목록이 사라지면(고르기를 닫음, 2명 미만) 이 목록의 실패 알림을 내린다. 그 '다시 시도'는 사라진 목록의 함수라서, 고르기를
      // 다시 열어 바꾼 순서를 모르고 옛 순서로 덮었다(PR #301 리뷰)
      dismissToastOf(SAVE_FAILED_OWNER);
    };
  }, []);

  // 줄을 옮기면 React가 DOM 줄을 다시 꽂으며 그 안의 포커스가 사라질 수 있다. 옮긴 버튼에 다시 포커스를 둔다
  useLayoutEffect(() => {
    const target = refocusRef.current;
    if (!target) return;
    refocusRef.current = null;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-move="${target.key}"]`);
    if (el && document.activeElement !== el) moveFocus(el, target.scroll);
  }, [order]);

  const rowHeight = () => (listRef.current?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 48;
  const listTop = () => listRef.current?.getBoundingClientRect().top ?? 0;

  /** 옮긴 순서를 알리고 저장한다. 알림의 '다시 시도'(옛 화면의 함수)도 부르므로 그린 값 대신 savedRef와 비교한다 */
  function commit(next: number[], movedId: number, control: Control) {
    setMessage(`${byId.get(movedId)?.nameKo ?? ""}, ${next.length}명 중 ${next.indexOf(movedId) + 1}번째`);
    if (next.join() === savedRef.current.join()) return;
    save(next, movedId, control);
  }

  /**
   * 순서를 쿠키에 저장한다. 서버까지 닿지 못하거나(연결 끊김) 서버가 실패하면 쿠키 순서는 그대로라 이 전환이 끝나며 목록이
   * 원래 순서로 돌아간다(useOptimistic). 별 저장과 같은 알림을 띄우고, 화면 낭독기에는 그 선수가 원래 자리로 돌아갔다고 알린다
   * (알림 띠도 읽히지만 두 알림이 한꺼번에 오면 낭독기가 하나를 건너뛸 수 있어 목록 알림에도 실패를 넣는다).
   * 새로 저장하면 앞 실패 알림을 내린다: 그 '다시 시도'는 실패한 때의 순서를 들고 있어서, 그사이 다시 옮긴 뒤 누르면 방금 옮긴
   * 것을 되돌렸다(PR #301 리뷰).
   * 저장이 겹쳐(빠르게 두 번 옮김) 앞 저장만 실패하면 알리지 않는다: 뒤 저장은 앞 이동까지 담은 순서(낙관적 순서)를 보내서 그 저장이
   * 되면 앞 이동도 저장되고, 안 되면 그 저장이 알린다(실제로는 저장됐는데 '원래 자리로 돌아갔어요'라고 했다, PR #301 리뷰)
   */
  function save(next: number[], movedId: number, control: Control) {
    const seq = ++saveSeqRef.current;
    dismissToastOf(SAVE_FAILED_OWNER);
    startTransition(async () => {
      setSaved(next);
      const result = await callAction(() => setMyPlayersOrder(next));
      // 앱의 다른 화면(홈·뉴스)이 돌아올 때 바뀐 순서로 다시 그리게 남긴다
      if (result.ok) noteMyChange();
      if (result.ok || seq !== saveSeqRef.current) return;
      haptic("error");
      // 원래 순서로 돌아가며 줄이 옮겨질 때 그 안의 포커스가 사라지지 않게, 지금 포커스가 있는 이 목록 버튼에 다시 둔다
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.dataset.move && listRef.current?.contains(active)) {
        refocusRef.current = { key: active.dataset.move, scroll: true };
      }
      setMessage(`${byId.get(movedId)?.nameKo ?? ""}, 저장하지 못해 원래 자리로 돌아갔어요`);
      // 그사이 목록이 사라졌으면('선수 고르기'를 닫음) 알리기만 한다
      const retryNow = mountedRef.current ? (press: ToastPress) => retry(next, movedId, control, press) : null;
      toastSaveFailed(result.failure, retryNow, SAVE_FAILED_OWNER);
    });
  }

  /**
   * 알림 '다시 시도': 저장하지 못한 순서(failed)를 다시 보낸다. 그사이 이 목록에서 다시 옮기면 이 알림은 내려가서(save) 누르는 때의
   * 순서는 실패한 뒤 돌아간 그대로다. 그사이 다른 곳에서 넣거나 뺀 선수만 맞춘다: 빠진 선수는 빼고, 새로 넣은 선수는 맨 뒤에 둔다
   * (서버 setMyPlayersOrder와 같은 규칙). 겹친 저장이 둘 다 실패했으면 두 이동을 함께 다시 보낸다. 옮긴 선수가 빠졌으면 그대로 둔다.
   * 알림 버튼에 포커스가 있었으면(알림과 함께 사라진다) 그 줄의 같은 버튼으로 돌려준다. 키보드로 눌렀을 때만 화면을 움직인다
   */
  function retry(failed: number[], id: number, control: Control, press: ToastPress) {
    const now = savedRef.current;
    if (!now.includes(id)) return;
    const next = [...failed.filter((x) => now.includes(x)), ...now.filter((x) => !failed.includes(x))];
    if (press.focused) {
      const key = `${id}-${control}`;
      moveFocus(listRef.current?.querySelector<HTMLElement>(`[data-move="${key}"]`), press.keyboard);
      // 순서가 바뀌면 줄이 옮겨지며 포커스가 사라질 수 있어 그린 뒤 다시 둔다(이미 그 자리면 그대로라 남기지 않는다)
      if (next.join() !== now.join()) refocusRef.current = { key, scroll: press.keyboard };
    }
    commit(next, id, control);
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>, id: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const y = e.clientY - listTop();
    const row = rowHeight();
    setDrag({ id, y, grab: y - order.indexOf(id) * row, row });
    setLive(order);
    // 앱 안이면 잡는 순간 가벼운 톡
    haptic("tap");
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (!drag || !live) return;
    const y = e.clientY - listTop();
    const to = Math.min(live.length - 1, Math.max(0, Math.round((y - drag.grab) / drag.row)));
    const from = live.indexOf(drag.id);
    if (to !== from) {
      setLive(move(live, from, to));
      // 한 칸 옮길 때마다 고르기 틱(토스처럼 칸을 넘는 것을 손끝에 알린다)
      haptic("select");
    }
    setDrag({ ...drag, y });
  }

  function onPointerEnd() {
    if (drag && live) commit(live, drag.id, "handle");
    setDrag(null);
    setLive(null);
  }

  /** 한 칸 위(-1)·아래(1)로. 맨 위·맨 아래면 그대로 */
  function moveBy(id: number, step: -1 | 1, control: Control) {
    const from = order.indexOf(id);
    const to = from + step;
    if (to < 0 || to >= order.length) return;
    refocusRef.current = { key: `${id}-${control}`, scroll: true };
    haptic("select");
    commit(move(order, from, to), id, control);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, id: number) {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (step === 0) return;
    e.preventDefault();
    moveBy(id, step, "handle");
  }

  return (
    <>
      <p id="order-help" className="sr-only">
        줄마다 위로·아래로 버튼이나 키보드 위·아래 화살표로 순서를 옮길 수 있어요. 손잡이를 끌어도 돼요.
      </p>
      {/* PC에서 ▲▼가 이름에서 멀어지지 않게 폭을 줄인다(근접성, 이슈 #257). 줄이 좁으면(@container) 그림용 번호 칸을 숨긴다 */}
      <ol ref={listRef} className="@container relative max-w-md">
        {order.map((id, index) => {
          const player = byId.get(id);
          if (!player) return null;
          const dragging = drag?.id === id;
          // 끄는 줄은 포인터를 따라 움직이되 목록 밖으로는 나가지 않는다.
          const offset = dragging
            ? Math.min(
                (order.length - 1 - index) * drag.row,
                Math.max(-index * drag.row, drag.y - drag.grab - index * drag.row),
              )
            : 0;
          return (
            <li
              key={id}
              className={`flex h-[max(3rem,48px)] items-center gap-[10px] rounded-xl px-1 ${dragging ? "relative z-10 bg-surface shadow-[var(--shadow-card-hover)]" : ""}`}
              style={dragging ? { transform: `translateY(${offset}px)` } : undefined}
            >
              <button
                type="button"
                aria-label={`${player.nameKo} 끌어서 옮기기`}
                aria-describedby="order-help"
                data-move={`${id}-handle`}
                onPointerDown={(e) => onPointerDown(e, id)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onKeyDown={(e) => onKeyDown(e, id)}
                className={`tap-target grid size-[36px] shrink-0 touch-none place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
              >
                <svg aria-hidden viewBox="0 0 16 16" className="size-4 fill-current">
                  <circle cx="5.5" cy="3.5" r="1.25" />
                  <circle cx="10.5" cy="3.5" r="1.25" />
                  <circle cx="5.5" cy="8" r="1.25" />
                  <circle cx="10.5" cy="8" r="1.25" />
                  <circle cx="5.5" cy="12.5" r="1.25" />
                  <circle cx="10.5" cy="12.5" r="1.25" />
                </svg>
              </button>
              {/* 간격은 px(큰 글씨에서 이름 칸을 지킨다). 줄 폭이 300px보다 좁으면(320px 화면 등) 번호 칸을 숨겨 이름을 남긴다 */}
              <span aria-hidden className="w-4 shrink-0 text-center text-caption font-bold tabular-nums text-muted @max-[300px]:hidden">
                {index + 1}
              </span>
              <PlayerAvatar size={28} nameKo={player.nameKo} photoUrl={player.photoUrl} teamAbbr={player.teamAbbr} photoTeamAbbr={player.photoTeamAbbr} />
              <span className="min-w-0 flex-1 truncate text-summary">{player.nameKo}</span>
              {/* ▲▼는 한 묶음(사이 간격 없음): 큰 글씨에서도 이름 칸이 남게(이슈 #257) */}
              <span className="flex shrink-0">
                <MoveButton
                  dir="up"
                  name={player.nameKo}
                  id={id}
                  atEnd={index === 0}
                  onMove={() => moveBy(id, -1, "up")}
                />
                <MoveButton
                  dir="down"
                  name={player.nameKo}
                  id={id}
                  atEnd={index === order.length - 1}
                  onMove={() => moveBy(id, 1, "down")}
                />
              </span>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </>
  );
}

/**
 * 한 칸 위·아래로 버튼(44px). 맨 위의 '위로'·맨 아래의 '아래로'는 끄되 disabled 대신 aria-disabled로 둔다:
 * 옮겨서 끝에 닿은 순간 버튼이 disabled가 되면 그 버튼에 있던 포커스가 사라진다.
 * 크기는 px로 고정한다(앱에서 글자를 키우면 rem 버튼 두 개가 이름 칸을 다 먹었다, 이슈 #257).
 * 꺼진 버튼은 아이콘만 흐리게 한다(버튼 전체를 흐리면 포커스 테두리까지 흐려진다)
 */
function MoveButton({
  dir,
  name,
  id,
  atEnd,
  onMove,
}: {
  dir: "up" | "down";
  name: string;
  id: number;
  atEnd: boolean;
  onMove: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${name} ${dir === "up" ? "위로" : "아래로"}`}
      aria-disabled={atEnd || undefined}
      data-move={`${id}-${dir}`}
      onClick={() => {
        if (!atEnd) onMove();
      }}
      // 꺼진 끝 버튼은 눌림 효과(press)도 없앤다(누를 수 있어 보이지 않게)
      className={`grid size-[44px] shrink-0 place-items-center rounded-lg text-muted ${
        atEnd ? "cursor-default [&>svg]:opacity-30" : "press cursor-pointer hover:bg-surface-2 hover:text-foreground"
      }`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir === "up" ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
      </svg>
    </button>
  );
}
