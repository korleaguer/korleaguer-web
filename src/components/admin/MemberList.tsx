"use client"; // 줄을 누르면 창을 열고, 한 명 자세히와 작업을 서버 함수로 불러서 클라이언트 컴포넌트다.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BottomSheet from "@/components/BottomSheet";
import Chevron from "@/components/Chevron";
import { PROVIDER_NAME, ProviderDisc } from "@/components/ProviderMark";
import { changeMemberRole, disconnectMember, loadMember, withdrawMember } from "@/lib/actions/adminMembers";
import type { AdminMember, AdminMemberDetail, MemberActionResult } from "@/lib/adminMembers";
import { callAction } from "@/lib/callAction";
import { formatDate, formatTime } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useHistorySheet } from "@/lib/useHistorySheet";

/**
 * 관리자 회원 목록과 한 명 창(korleaguer-server#528). 줄을 누르면 휴대폰은 아래 창, PC(1024px 이상)는 오른쪽 옆 칸이 열린다
 * (그 자리에서 펼치지 않는다, UX-DIRECTION §3 밀도). 창 안에서 로그인 끊기·관리자 지정과 해제·대리 탈퇴를 하고, 셋 다 한 번 더 확인한다.
 * 대리 탈퇴는 되돌릴 수 없다고 적는다. 자기 자신과 관리자 계정에는 api가 막는 버튼을 처음부터 두지 않는다.
 * 이름·이메일을 받지 않아 회원은 공급자와 회원번호 앞 네 글자로만 알아본다.
 */
export default function MemberList({ members }: { members: AdminMember[] }) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const { open, openSheet, close } = useHistorySheet("adminMemberSheet", triggerRef);
  const [picked, setPicked] = useState<AdminMember | null>(null);

  function show(member: AdminMember, button: HTMLButtonElement) {
    triggerRef.current = button;
    setPicked(member);
    openSheet();
  }

  return (
    <>
      <ul className="card divide-y divide-line">
        {members.map((member) => (
          <li key={member.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={(e) => show(member, e.currentTarget)}
              className="press flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2"
            >
              <ProviderDisc provider={member.provider} size="size-9" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-summary font-semibold tabular-nums">
                    <span className="sr-only">{PROVIDER_NAME[member.provider]} 회원번호 </span>
                    {member.subjectHint}
                  </span>
                  {member.role === "ADMIN" && <span className="text-meta font-semibold text-accent-ink">관리자</span>}
                </span>
                <span className="mt-0.5 block text-meta text-muted tabular-nums">
                  가입 {formatDate(member.createdAt)} · 최근 로그인 {formatDate(member.lastLoginAt)}
                </span>
                <span className="block text-meta text-muted tabular-nums">
                  내 선수 {member.playerCount}명 · 로그인 기기 {member.sessionCount}개
                </span>
              </span>
              <Chevron />
            </button>
          </li>
        ))}
      </ul>
      {open && picked && (
        <MemberSheet
          key={picked.id}
          member={picked}
          onClose={close}
          onChanged={() => router.refresh()}
          onGone={() => {
            close();
            router.refresh();
          }}
        />
      )}
    </>
  );
}

type Confirming = "disconnect" | "grant" | "revoke" | "withdraw" | null;

/** 한 명 창: 연 뒤 서버 함수로 자세히를 받는다. 작업은 확인을 한 번 더 받고, 끝나면 다시 받는다 */
function MemberSheet({
  member,
  onClose,
  onChanged,
  onGone,
}: {
  member: AdminMember;
  onClose: () => void;
  /** 목록 숫자(로그인 기기·역할)가 바뀌었다 */
  onChanged: () => void;
  /** 회원이 없어졌다(대리 탈퇴) */
  onGone: () => void;
}) {
  const [detail, setDetail] = useState<AdminMemberDetail | "loading" | "missing" | "denied" | "error">("loading");
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [busy, setBusy] = useState(false);
  // 다시 받기를 부를 때마다 올린다. 이 값이 바뀌면 아래 효과가 자세히를 다시 받는다
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let live = true;
    void callAction(() => loadMember(member.id)).then((result) => {
      if (!live) return;
      if (!result.ok || result.value.state === "error") setDetail("error");
      else if (result.value.state === "denied") setDetail("denied");
      else if (result.value.state === "missing") setDetail("missing");
      else setDetail(result.value.value);
    });
    return () => {
      live = false;
    };
  }, [member.id, loads]);

  function reload() {
    setDetail("loading");
    setLoads((n) => n + 1);
  }

  async function run(kind: Exclude<Confirming, null>, action: () => Promise<MemberActionResult>, done: string) {
    setBusy(true);
    const result = await callAction(action);
    setBusy(false);
    setConfirming(null);
    const outcome: MemberActionResult = result.ok ? result.value : { ok: false, reason: "failed" };
    if (!outcome.ok) {
      toast(failureText(outcome.reason), { tone: "error" });
      // 다른 관리자가 먼저 탈퇴시켰으면 목록에서도 빼야 한다
      if (outcome.reason === "not-found") onChanged();
      reload();
      return;
    }
    toast(done, { tone: "success" });
    if (kind === "withdraw") {
      onGone();
      return;
    }
    onChanged();
    reload();
  }

  const title = confirming ? CONFIRM_TITLE[confirming] : `${PROVIDER_NAME[member.provider]} ${member.subjectHint}`;
  return (
    <BottomSheet title={title} onClose={onClose} side widthClassName="sm:max-w-md">
      {confirming ? (
        <ConfirmBody
          kind={confirming}
          detail={typeof detail === "object" ? detail : null}
          busy={busy}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            if (confirming === "disconnect") void run("disconnect", () => disconnectMember(member.id), "모든 기기에서 로그아웃시켰어요");
            if (confirming === "grant") void run("grant", () => changeMemberRole(member.id, "ADMIN"), "관리자로 지정했어요");
            if (confirming === "revoke") void run("revoke", () => changeMemberRole(member.id, "USER"), "관리자에서 해제했어요");
            if (confirming === "withdraw") void run("withdraw", () => withdrawMember(member.id), "탈퇴시켰어요");
          }}
        />
      ) : detail === "loading" ? (
        <p className="py-8 text-center text-meta text-muted" role="status">
          불러오는 중
        </p>
      ) : detail === "missing" ? (
        <p className="py-8 text-center text-body text-muted">이미 탈퇴한 회원이에요</p>
      ) : detail === "denied" ? (
        <p className="py-8 text-center text-body text-muted" role="alert">
          {failureText("denied")}
        </p>
      ) : detail === "error" ? (
        <div className="py-6 text-center" role="alert">
          <p className="text-body text-muted">회원 정보를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={reload}
            className="press mt-3 h-[44px] rounded-full bg-surface-2 px-5 text-button hover:bg-line"
          >
            다시 불러오기
          </button>
        </div>
      ) : (
        <DetailBody detail={detail} onAsk={setConfirming} />
      )}
    </BottomSheet>
  );
}

const CONFIRM_TITLE: Record<Exclude<Confirming, null>, string> = {
  disconnect: "로그인을 끊을까요?",
  grant: "관리자로 지정할까요?",
  revoke: "관리자에서 해제할까요?",
  withdraw: "탈퇴시킬까요?",
};

function DetailBody({ detail, onAsk }: { detail: AdminMemberDetail; onAsk: (kind: Confirming) => void }) {
  const { member, players, sessions, self } = detail;
  const admin = member.role === "ADMIN";
  return (
    <div className="pb-2 pt-2">
      <div className="flex items-center gap-3">
        <ProviderDisc provider={member.provider} size="size-10" />
        <div className="min-w-0">
          <p className="text-reading font-semibold tabular-nums">
            {PROVIDER_NAME[member.provider]} · {member.subjectHint}
            {admin && <span className="ml-2 text-meta text-accent-ink">관리자</span>}
          </p>
          <p className="text-meta text-muted tabular-nums">
            계정 {member.id}
            {self && " · 내 계정"}
          </p>
        </div>
      </div>

      <dl className="mt-4 grid gap-y-2 text-meta">
        <Row label="가입">{moment(member.createdAt)}</Row>
        <Row label="최근 로그인">{moment(member.lastLoginAt)}</Row>
      </dl>

      <h3 className="mt-5 text-label">내 선수 {players.length}명</h3>
      {players.length === 0 ? (
        <p className="mt-1 text-meta text-muted">없음</p>
      ) : (
        <p className="mt-1 text-body">{players.map((p) => p.name).join(", ")}</p>
      )}

      <h3 className="mt-5 text-label">로그인 기기 {sessions.length}개</h3>
      {sessions.length === 0 ? (
        <p className="mt-1 text-meta text-muted">없음</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {/* 같은 순간에 만든 세션은 시각이 겹칠 수 있고, 목록 순서는 바뀌지 않아 번호를 key로 쓴다 */}
          {sessions.map((s, i) => (
            <li key={i} className="py-2 text-meta tabular-nums">
              마지막 사용 {moment(s.lastAccessAt)}
              <span className="block text-caption text-muted">
                로그인 {moment(s.createdAt)} · 끝남 {formatDate(s.expiresAt)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {self ? (
        <p className="mt-6 text-meta text-muted">내 계정은 여기서 바꿀 수 없어요</p>
      ) : (
        <div className="mt-6 space-y-2.5">
          <ActionButton disabled={sessions.length === 0} onClick={() => onAsk("disconnect")}>
            모든 기기에서 로그아웃
          </ActionButton>
          <ActionButton onClick={() => onAsk(admin ? "revoke" : "grant")}>
            {admin ? "관리자에서 해제" : "관리자로 지정"}
          </ActionButton>
          {admin ? (
            <p className="pt-1 text-meta text-muted">관리자는 해제한 뒤에 탈퇴시킬 수 있어요</p>
          ) : (
            <ActionButton danger onClick={() => onAsk("withdraw")}>
              탈퇴시키기
            </ActionButton>
          )}
        </div>
      )}
    </div>
  );
}

/** 확인 몸: 무엇이 일어나는지 + 취소·확인. 되돌릴 수 없는 일이라 처음 포커스는 '취소'에 둔다 */
function ConfirmBody({
  kind,
  detail,
  busy,
  onCancel,
  onConfirm,
}: {
  kind: Exclude<Confirming, null>;
  detail: AdminMemberDetail | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const players = detail?.players.length ?? 0;
  const sessions = detail?.sessions.length ?? 0;
  const lines: Record<Exclude<Confirming, null>, string[]> = {
    disconnect: [`로그인한 기기 ${sessions}개에서 모두 로그아웃돼요`, "계정과 내 선수는 그대로예요. 다시 로그인할 수 있어요"],
    grant: ["관리자 화면에 들어와 회원과 데이터를 바꿀 수 있게 돼요", "다음 요청부터 바로 적용돼요"],
    revoke: ["관리자 화면에 들어올 수 없게 돼요", "다음 요청부터 바로 적용돼요"],
    withdraw: [
      players > 0 ? `계정과 저장한 내 선수 ${players}명을 지워요` : "계정을 지워요",
      "모든 기기에서 로그아웃돼요",
      detail?.member.provider === "KAKAO" ? "카카오 연결도 끊어요" : "구글 연결은 그 사람이 구글 계정에서 지워야 해요",
      "되돌릴 수 없어요",
    ],
  };
  const confirmLabel = { disconnect: "로그아웃시키기", grant: "지정", revoke: "해제", withdraw: "탈퇴시키기" }[kind];
  return (
    <div className="pb-1 pt-2">
      <ul className="list-disc space-y-1 pl-5 text-reading">
        {lines[kind].map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          className="press h-[50px] rounded-xl bg-surface-2 text-button text-foreground hover:bg-line"
        >
          취소
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className="press h-[50px] rounded-xl bg-foreground text-button text-surface disabled:opacity-60"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  disabled = false,
  danger = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`press h-[50px] w-full rounded-xl bg-surface-2 text-button hover:bg-line disabled:opacity-50 ${danger ? "text-danger-fg" : "text-foreground"}`}
    >
      {children}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3">
      <dt className="w-20 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 tabular-nums">{children}</dd>
    </div>
  );
}

/** "12월 9일(수) 01:05"(한국 시간) */
function moment(value: string): string {
  return `${formatDate(value)} ${formatTime(value)}`;
}

function failureText(reason: Extract<MemberActionResult, { ok: false }>["reason"]): string {
  switch (reason) {
    case "self":
      return "내 계정에는 할 수 없어요";
    case "admin-target":
      return "관리자는 해제한 뒤에 탈퇴시킬 수 있어요";
    case "not-admin":
      return "그사이 관리자에서 해제됐어요";
    case "not-found":
      return "이미 탈퇴한 회원이에요";
    case "denied":
      return "관리자 권한이 없어요. 다시 로그인해 주세요";
    case "failed":
      return "하지 못했어요. 잠시 뒤 다시 해 주세요";
  }
}
