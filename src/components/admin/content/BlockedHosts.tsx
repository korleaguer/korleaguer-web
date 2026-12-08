"use client"; // 사이트를 더하고 빼는 버튼이 서버 함수를 불러서 클라이언트 컴포넌트다.

import { useState, type FormEvent } from "react";
import type { AdminBlockedHost } from "@/lib/adminContentShared";
import { block, unblock } from "@/lib/actions/adminContent";
import { formatDate } from "@/lib/format";
import LoadingDots from "@/components/LoadingDots";
import { stateActionClass } from "@/components/StateNotice";
import ConfirmButton from "./ConfirmButton";
import { fieldClass } from "./fields";
import { run } from "./run";

const DAYS = [7, 30, 90, 365] as const;

/**
 * 기사 페이지를 읽지 않는 사이트(피드는 계속 받는다). 수집이 401·403·451을 받아 스스로 30일 막은 사이트도 함께 보인다.
 * 기간이 지난 사이트는 다음 수집 때 다시 읽어 본다('기간 지남').
 */
export default function BlockedHosts({ initial }: { initial: AdminBlockedHost[] }) {
  const [hosts, setHosts] = useState(initial);
  const [host, setHost] = useState("");
  const [days, setDays] = useState<number>(30);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; alarm: boolean } | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    const name = host.trim().toLowerCase();
    if (!name) return;
    setBusy("+");
    setNotice(null);
    const result = await run(() => block(name, days));
    setBusy(null);
    if (result.ok) {
      setHosts(result.data.hosts);
      setHost("");
      setNotice({ text: `${name}의 기사 페이지를 ${days}일 동안 막았습니다`, alarm: false });
    } else {
      setNotice({ text: result.message, alarm: true });
    }
  }

  async function remove(name: string) {
    setBusy(name);
    setNotice(null);
    const result = await run(() => unblock(name));
    setBusy(null);
    if (result.ok) {
      setHosts(result.data.hosts);
      setNotice({ text: `${name} 막기를 풀었습니다. 다음 수집부터 기사 페이지를 읽습니다`, alarm: false });
    } else if (result.notFound) {
      // 다른 탭에서 이미 풀었으면(404) 목록에서도 뺀다
      setHosts((list) => list.filter((h) => h.host !== name));
      setNotice({ text: `${name}은 이미 풀려 있었습니다`, alarm: false });
    } else {
      setNotice({ text: result.message, alarm: true });
    }
  }

  return (
    <div className="mt-3 space-y-4">
      <form onSubmit={add} className="card flex flex-wrap items-end gap-3 px-4 py-3">
        <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-meta text-muted">
          사이트 주소
          <input
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="example.com"
            maxLength={253}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-meta text-muted">
          기간
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={fieldClass}>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d}일
              </option>
            ))}
          </select>
        </label>
        <button type="submit" aria-busy={busy === "+"} disabled={busy !== null || host.trim() === ""} className={stateActionClass}>
          <LoadingDots loading={busy === "+"}>막기</LoadingDots>
        </button>
      </form>
      <p role="status" className={`min-h-5 px-1 text-meta ${notice?.alarm ? "text-danger-fg" : "text-muted"}`}>
        {notice?.text}
      </p>

      {hosts.length === 0 ? (
        <p className="card px-4 py-5 text-body text-muted">막은 사이트가 없습니다.</p>
      ) : (
        <ul className="card divide-y divide-line">
          {hosts.map((h) => (
            <li key={h.host} className="flex items-center justify-between gap-3 px-4 py-2">
              <span className="min-w-0">
                <span className="block break-all text-body font-semibold">{h.host}</span>
                <span className={`block text-meta tabular-nums ${h.active ? "text-muted" : "text-danger-fg"}`}>
                  {formatDate(h.blockedUntil)}까지{h.active ? "" : " · 기간 지남"}
                </span>
              </span>
              <ConfirmButton
                question={`${h.host} 막기를 풀까요?`}
                detail="다음 수집부터 이 사이트의 기사 페이지를 다시 읽습니다."
                confirmLabel="풀기"
                busy={busy === h.host}
                disabled={busy !== null}
                onConfirm={() => remove(h.host)}
              >
                풀기
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
