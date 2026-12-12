import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

/*
 * 아래 창의 움직임 숫자는 여기(와 globals.css의 .game-sheet·sheet-scrim-in)에서만 읽힌다. 사용자 11-19 A안 시트형, 이슈 #338.
 * 열기는 CSS가 340ms로 한다(휴대폰 창·덮개 340ms, 640px 이상 200ms). 닫기·끌기는 값이 지금 위치에서 시작해야 해서 여기서 Web Animations로 한다.
 */
/** 아래로 이만큼 끌면 닫는다(px) */
const SWIPE_CLOSE = 96;
/** 이보다 빠르게 아래로 튕기면(마지막 약 100ms, px/ms) 덜 끌었어도 닫는다 */
const FLICK_SPEED = 0.4;
/** 튕김 속도를 재는 구간(ms) */
const FLICK_WINDOW = 100;
/** 닫기 버튼·바깥·Esc로 닫을 때 내려가는 시간(ms). 곡선은 아래 EASE_SHEET_FROM_REST */
const CLOSE_MS = 300;
/** 끌다 놓았을 때 남은 거리 비율에 따라 160~260ms */
const DRAG_CLOSE_MIN_MS = 160;
const DRAG_CLOSE_EXTRA_MS = 100;
/** 놓았는데 덜 끌어서 제자리로 돌아오는 시간(ms) */
const RETURN_MS = 260;
/** 640px 이상 가운데 창이 사라지는 시간(ms) */
const POP_CLOSE_MS = 150;
/** 동작 줄이기: 닫을 때 흐려지는 시간(ms) */
const FADE_MS = 150;
/** 덮개 짙기(열린 상태). CSS의 bg-black/40과 같아야 한다 */
const SCRIM_ALPHA = 0.4;
/** 시트 곡선. globals.css의 --ease-sheet와 같다. 출발이 빨라서 손가락 속도를 이어받는 끌다 놓기(닫기·되돌아오기)에 쓴다 */
const EASE_SHEET = "cubic-bezier(0.32, 0.72, 0, 1)";
/**
 * 멈춰 있던 창이 닫기 버튼·바깥·Esc로 내려갈 때의 곡선: 출발 속도 0, 끝은 시트 곡선처럼 천천히 멈춘다.
 * 시트 곡선을 그대로 쓰면 첫 50ms에 63%가 내려가서, 사파리 앱 녹화에서 첫 그려진 프레임이 이미 82% 내려간 채라 '사라짐'으로 보였다(이슈 #338)
 */
const EASE_SHEET_FROM_REST = "cubic-bezier(0.32, 0, 0.24, 1)";

const scrim = (alpha: number) => `rgba(0, 0, 0, ${alpha})`;

/** 창이 모달에서 풀렸다고 창(<dialog>)에 알리는 이벤트 이름. useModalDialog·useAppModal이 듣는다 */
export const SHEET_LET_GO = "sheet-let-go";

/**
 * 이 창을 모달에서 풀어도 되나. 다른 모달 창 위에 겹쳐 연 창(성적표 창 위 거론 구단 창)은 풀지 않는다. 일반 창이 되면 바깥 모달 창
 * 아래로 깔려 내려가는 모습이 가려지고, 뒤 화면은 바깥 창이 계속 막고 있어 풀어도 얻는 것이 없다
 */
const canLetGo = (dialog: HTMLElement): dialog is HTMLDialogElement =>
  dialog instanceof HTMLDialogElement &&
  dialog.open &&
  dialog.matches(":modal") &&
  document.querySelectorAll("dialog:modal").length <= 1;

/**
 * 닫기가 시작되면 창을 모달에서 푼다(#521). 내려가는 300ms 동안 창이 모달이면 뒤 화면이 눌리지 않고(inert) 앱도 아래 탭을
 * 막고 있어서, 닫자마자 누른 줄·탭이 먹지 않았다. close() 다음 바로 show()로 다시 열어 top layer에서만 빼고(같은 실행 안이라
 * 사라지는 프레임은 그려지지 않는다), 누름은 뒤 화면으로 흘려보낸다. 머리글(z-40) 위, 알림 띠(z-50) 아래에 그린다.
 * close() 뒤 'close' 이벤트는 늦게 와서 창이 다시 열려 있으므로, 풀렸다는 것은 SHEET_LET_GO로 따로 알린다.
 * 푼 창은 숨긴다(아래 ghostOf)
 */
const letGo = (panel: HTMLElement, dialog: HTMLDialogElement) => {
  // 다시 열 때 CSS 열기 움직임(.game-sheet sheet-up, 덮개 sheet-scrim-in)이 새로 걸리지 않게 막는다
  panel.style.animation = "none";
  dialog.style.animation = "none";
  dialog.style.pointerEvents = "none";
  dialog.style.zIndex = "45";
  dialog.close();
  dialog.show();
  dialog.dispatchEvent(new Event(SHEET_LET_GO));
  // 내려가는 모습은 사본(ghostOf)이 그린다. 진짜 창은 부르는 쪽이 지울 때까지 숨겨 둔다
  dialog.style.visibility = "hidden";
};

/**
 * 내려가는 모습만 그리는 창의 사본(body 맨 끝, 누를 수 없고 화면 낭독기에도 숨김). 진짜 창은 닫기를 시작하자마자 닫는다(onClose).
 * 진짜 창이 300ms 동안 내려간 뒤에 닫으면, 그사이 뒤 화면에서 누른 다른 창이 주소 기록을 쌓고, 이 창이 늦게 부른 뒤로 가기가 새 창의
 * 기록을 지웠다. 새 창은 바로 사라지고 이 창은 보이지 않는 채 남아 스크롤 잠금이 풀리지 않았다(#560). 사본은 지금 모습 그대로라
 * 창 안 스크롤 위치도 옮겨 둔다
 */
const ghostOf = (panel: HTMLElement, dialog: HTMLElement) => {
  const ghost = dialog.cloneNode(true) as HTMLElement;
  const ghostPanel = ghost.children[Array.prototype.indexOf.call(dialog.children, panel)] as HTMLElement;
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.style.animation = "none";
  ghost.style.pointerEvents = "none";
  ghost.style.zIndex = "45";
  ghostPanel.style.animation = "none";
  document.body.append(ghost);
  const from = dialog.querySelectorAll("*");
  const to = ghost.querySelectorAll("*");
  from.forEach((el, i) => {
    if (el.scrollTop > 0 && to[i]) to[i].scrollTop = el.scrollTop;
  });
  return { panel: ghostPanel, dialog: ghost };
};

/** 움직임을 시작할 지금 모습: 창 위치·투명도와 덮개 짙기 */
type Start = { from: Keyframe; shade: string };
const startOf = (panel: HTMLElement, dialog: HTMLElement): Start => {
  const style = getComputedStyle(panel);
  return { from: { transform: style.transform, opacity: style.opacity }, shade: getComputedStyle(dialog).backgroundColor };
};

/** 덮개 = 패널 부모 <dialog>의 배경색. 훅 밖 함수로 둔 것은 린트가 ref에서 나온 값의 직접 수정을 막기 때문이다 */
const setScrim = (panel: HTMLElement, color: string) => {
  if (panel.parentElement) panel.parentElement.style.backgroundColor = color;
};

/**
 * 아래 창(휴대폰) 손잡이·머리 줄을 아래로 끌어 닫기. 경기 상세·거론 구단·성적표 창과 공통 틀 BottomSheet가 같이 쓴다.
 * 끄는 동안은 손가락을 따라 내려오고 덮개(<dialog> 배경)도 같이 옅어진다. 놓을 때 SWIPE_CLOSE를 넘었거나 아래로 빠르게 튕겼으면
 * 지금 위치에서 아래로 미끄러져 내려간 뒤 닫고, 아니면 제자리로 돌아온다. 움직임 줄이기 설정이면 바로 닫고 바로 돌아온다.
 * 마우스로는 끌지 않고(PC 가운데 창은 닫기·바깥 누르기·Esc), 머리 줄의 버튼에서 시작한 누름은 버튼에 맡긴다.
 * 창의 다른 닫기(닫기 버튼·바깥 누르기·Esc)는 돌려주는 close로 부른다(아래 close 설명).
 * 뒤로 가기(popstate)로 닫히는 길은 여는 쪽이 부품을 바로 지워서 움직임 없이 닫힌다. 여는 쪽은 고치지 않기로 했다(이슈 #338).
 *
 * 패널의 부모가 <dialog>라는 것에 기댄다(.game-sheet가 dialog의 바로 아래 자식). 덮개를 dialog 배경색으로 그리기 때문이다.
 */
export function useSheetDrag(panelRef: RefObject<HTMLElement | null>, onClose: () => void) {
  const drag = useRef<{ y: number; dy: number; moves: { t: number; dy: number }[] } | null>(null);
  /** 내려가며 닫히는 중이면 그 타이머를 치우는 함수. 그동안은 다시 닫지도 끌지도 않고, 창이 먼저 지워지면 치운다 */
  const closing = useRef<(() => void) | null>(null);
  /**
   * 덜 끌어 제자리로 돌아오는 중이면 그 끝맺음을 멈추는 함수. 돌아오는 중에 다시 끌거나 닫으면 먼저 멈춘다:
   * 그대로 두면 늦게 도는 끝맺음이 인라인 위치를 비우고 애니메이션을 취소해, 끄는 창이 위로 튀거나 내려가던 창이 되돌아왔다
   */
  const returning = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      closing.current?.();
      returning.current?.();
    },
    [],
  );

  /** 지금 위치에서 시작해 창·덮개를 같이 움직인다. 끝나면(또는 시간+50ms 타이머가 먼저 오면) 한 번만 done */
  const play = (
    panel: HTMLElement,
    dialog: HTMLElement,
    panelTo: Keyframe,
    scrimTo: string,
    ms: number,
    done: () => void,
    easing: string = EASE_SHEET,
    start: Start = startOf(panel, dialog),
  ) => {
    // 지금 보이는 값(start)에서, 남아 있는 애니메이션(CSS 열기 등)을 취소한 뒤 거기서부터 움직인다. 사파리(WebKit)는 끝난 CSS
    // 열기 애니메이션이 남아 있으면 새 닫기 애니메이션을 그리지 않고, 끝날 때까지 제자리에 있다가 한 번에 사라졌다(이슈 #338 녹화).
    // 끌기는 시작할 때 이미 취소해서 끌어 닫기만 제대로 내려갔다
    const { from, shade } = start;
    panel.getAnimations().forEach((x) => x.cancel());
    dialog.getAnimations().forEach((x) => x.cancel());
    const options = { duration: ms, easing, fill: "forwards" as const };
    const a = panel.animate([from, panelTo], options);
    const b = dialog.animate([{ backgroundColor: shade }, { backgroundColor: scrimTo }], options);
    let timer = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      done();
    };
    // 탭이 숨겨지면 애니메이션이 끝나지 않을 수 있어 타이머도 둔다. 먼저 오는 쪽에서 한 번만 끝낸다
    timer = window.setTimeout(finish, ms + 50);
    Promise.all([a.finished, b.finished]).then(finish, () => {});
    return () => {
      finished = true;
      window.clearTimeout(timer);
    };
  };

  /** 아래로(또는 흐려지며) 사라진 뒤 onClose. 닫는 중에는 같은 길로 두 번 오지 않는다. fromRest: 멈춰 있던 창(버튼·바깥·Esc) */
  const slideOut = (ms: number, pop: boolean, fromRest: boolean) => {
    const panel = panelRef.current;
    const dialog = panel?.parentElement;
    if (!panel || !dialog) {
      onClose();
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const panelTo: Keyframe = reduced
      ? { opacity: 0 }
      : pop
        ? { opacity: 0, transform: "scale(0.98)" }
        : { transform: "translateY(100%)" };
    const duration = reduced ? FADE_MS : pop ? POP_CLOSE_MS : ms;
    const easing = fromRest ? EASE_SHEET_FROM_REST : EASE_SHEET;
    if (!canLetGo(dialog)) {
      // 겹쳐 연 창은 뒤가 바깥 창에 막혀 다른 창이 끼어들 수 없다. 진짜 창이 내려간 뒤에 닫는다
      closing.current = play(panel, dialog, panelTo, scrim(0), duration, onClose, easing);
      return;
    }
    // 지금 모습(열리는 중이면 그 위치)을 먼저 읽고 사본을 만든 뒤 진짜 창을 풀어 숨긴다(letGo). 사본이 내려가고 끝나면 지워진다.
    // 진짜 창은 바로 닫는다(부르는 쪽이 부품을 지운다). 지워지기 전까지 다시 닫지 않게 closing만 채워 둔다(사본은 따로 끝난다)
    const start = startOf(panel, dialog);
    const ghost = ghostOf(panel, dialog);
    letGo(panel, dialog);
    play(ghost.panel, ghost.dialog, panelTo, scrim(0), duration, () => ghost.dialog.remove(), easing, start);
    closing.current = () => {};
    onClose();
  };

  const onDragStart = (e: ReactPointerEvent<HTMLElement>) => {
    const panel = panelRef.current;
    if (!panel || closing.current || e.pointerType === "mouse" || (e.target as HTMLElement).closest("button")) return;
    returning.current?.();
    returning.current = null;
    // 열리거나 돌아오는 중이면 멈추고 손가락을 바로 따라오게 한다. 도는 애니메이션이 인라인 transform을 이기기 때문에 취소해야 한다.
    // 취소하면 창·덮개가 애니메이션 전 값으로 뛰므로, 지금 보이는 위치·짙기를 먼저 읽어 인라인으로 붙들고 거기서부터 끈다
    const from = Math.max(0, new DOMMatrix(getComputedStyle(panel).transform).m42);
    const shade = panel.parentElement ? getComputedStyle(panel.parentElement).backgroundColor : "";
    panel.getAnimations().forEach((a) => a.cancel());
    panel.parentElement?.getAnimations().forEach((a) => a.cancel());
    panel.style.transform = from > 0 ? `translateY(${from}px)` : "";
    if (from > 0) setScrim(panel, shade);
    drag.current = { y: e.clientY - from, dy: from, moves: [] };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onDragMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    const panel = panelRef.current;
    if (!d || !panel) return;
    d.dy = Math.max(0, e.clientY - d.y);
    panel.style.transform = `translateY(${d.dy}px)`;
    // 덮개는 내려간 만큼 옅어진다
    const ratio = Math.min(1, d.dy / Math.max(1, panel.offsetHeight));
    setScrim(panel, scrim(SCRIM_ALPHA * (1 - ratio)));
    const now = e.timeStamp;
    d.moves.push({ t: now, dy: d.dy });
    while (d.moves.length > 1 && d.moves[0].t < now - FLICK_WINDOW) d.moves.shift();
  };

  const onDragEnd = () => {
    const d = drag.current;
    const panel = panelRef.current;
    const dialog = panel?.parentElement;
    drag.current = null;
    if (!d || !panel || !dialog) return;
    const first = d.moves[0];
    const last = d.moves[d.moves.length - 1];
    const speed =
      first && last && last.t > first.t && performance.now() - last.t < FLICK_WINDOW
        ? (last.dy - first.dy) / (last.t - first.t)
        : 0;
    const close = d.dy > SWIPE_CLOSE || speed > FLICK_SPEED;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      panel.style.transform = "";
      setScrim(panel, "");
      if (close) onClose();
      return;
    }
    if (close) {
      const remaining = Math.max(0, 1 - d.dy / Math.max(1, panel.offsetHeight));
      slideOut(DRAG_CLOSE_MIN_MS + DRAG_CLOSE_EXTRA_MS * remaining, false, false);
      return;
    }
    // 제자리로: 지금 위치에서 같은 곡선으로 돌아오고, 끝나면 인라인 스타일을 비운다(돌아오는 중에 다시 끌거나 닫으면 returning으로 멈춘다)
    returning.current = play(panel, dialog, { transform: "none" }, scrim(SCRIM_ALPHA), RETURN_MS, () => {
      returning.current = null;
      panel.style.transform = "";
      setScrim(panel, "");
      panel.getAnimations().forEach((a) => a.cancel());
      dialog.getAnimations().forEach((a) => a.cancel());
    });
  };

  /**
   * 끌기 말고 다른 길로 닫을 때(닫기 버튼·바깥 누르기·Esc). 창은 지금 위치에서 아래로 내려가고(640px 이상은 살짝 작아지며 흐려지고)
   * 덮개도 같이 옅어진 뒤 onClose를 부른다. 그동안 dialog는 열어 둔다(dialog.close()를 먼저 부르면 top layer에서 빠져 바로 사라진다).
   * 내려가는 중에 다시 불린 close·끌기는 무시한다: onClose를 두 번 부르면 뒤로 가기로 닫는 창(경기 상세·거론 구단)은 popstate가
   * 창을 지우기 전에 뒤로 가기가 두 번 일어나 페이지를 떠날 수 있었다(PR #291 리뷰)
   */
  const close = () => {
    if (closing.current) return;
    drag.current = null;
    returning.current?.();
    returning.current = null;
    slideOut(CLOSE_MS, window.matchMedia("(min-width: 40rem)").matches, true);
  };

  return { onDragStart, onDragMove, onDragEnd, close };
}
