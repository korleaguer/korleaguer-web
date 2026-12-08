import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MEMBER_FILTERS, memberFilterOf, memberPageOf, readAdminMembers, type MemberFilter } from "@/lib/adminMembers";
import { formatCount } from "@/lib/format";
import MemberList from "@/components/admin/MemberList";
import PillNav from "@/components/PillNav";
import ReloadButton from "@/components/ReloadButton";
import StateNotice, { stateActionClass } from "@/components/StateNotice";

// 관리자 회원 관리(korleaguer-server#528). 목록은 서버가 그리고, 거르기·쪽 넘기기는 주소(?filter=, ?page=)로 한다.
// 한 명 보기와 작업(로그인 끊기·관리자 지정·대리 탈퇴)은 MemberList의 창에서 한다.
export const metadata: Metadata = { title: "회원 관리" };

export default function AdminMembersPage({ searchParams }: PageProps<"/admin/members">) {
  // 세션 쿠키와 주소를 읽어 요청마다 다른 화면이다. 같은 관리자 레이아웃 안에서 옮겨 올 때도 바로 바뀌게
  // 페이지에 따로 Suspense를 둔다(cacheComponents)
  return (
    <Suspense fallback={null}>
      <MembersBody searchParams={searchParams} />
    </Suspense>
  );
}

async function MembersBody({ searchParams }: Pick<PageProps<"/admin/members">, "searchParams">) {
  const params = await searchParams;
  const filter = memberFilterOf(params.filter);
  const page = memberPageOf(params.page);
  const result = await readAdminMembers(filter, page);
  if (result.state === "denied") notFound();

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
        <h1 className="text-display">회원</h1>
        {result.state === "ok" && (
          <p className="text-meta text-muted tabular-nums">{formatCount(result.value.total)}명</p>
        )}
      </div>

      <PillNav
        label="회원 거르기"
        scroll={false}
        className="mt-4 -mx-1 gap-0.5 overflow-x-auto px-1 pb-1"
        // 칸 높이 44px(누름 영역, UX-DIRECTION §2)
        itemClass="whitespace-nowrap px-3 py-3 text-button"
        idleClass="text-muted hover:bg-surface-2 hover:text-foreground"
        items={MEMBER_FILTERS.map((f) => ({
          href: hrefOf(f.key, 0),
          label: f.label,
          current: f.key === filter ? "page" : undefined,
        }))}
      />

      <div className="mt-3">
        {result.state === "ok" ? (
          result.value.members.length === 0 ? (
            <StateNotice
              emoji="🫙"
              title={page > 0 ? "이 쪽에는 회원이 없어요" : filter === "all" ? "아직 회원이 없어요" : "이 조건의 회원이 없어요"}
              action={
                page > 0 ? (
                  <Link href={hrefOf(filter, 0)} className={stateActionClass}>
                    첫 쪽으로
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* 거르기·쪽이 바뀌면 고른 회원·열린 창을 버린다 */}
              <MemberList key={`${filter}-${page}`} members={result.value.members} />
              <Pager filter={filter} page={result.value.page} totalPages={result.value.totalPages} />
            </>
          )
        ) : (
          // error와 missing(목록 주소가 없음, 서버가 아직 옛 판일 때)은 같은 안내
          <StateNotice alert emoji="😵" title="회원 목록을 불러오지 못했어요" action={<ReloadButton />} />
        )}
      </div>
    </div>
  );
}

function hrefOf(filter: MemberFilter, page: number): string {
  const query = new URLSearchParams();
  if (filter !== "all") query.set("filter", filter);
  if (page > 0) query.set("page", String(page));
  const text = query.toString();
  return text ? `/admin/members?${text}` : "/admin/members";
}

/** 쪽 넘기기: "‹ 이전 · 2 / 5 · 다음 ›". 한 쪽뿐이면 그리지 않는다 */
function Pager({ filter, page, totalPages }: { filter: MemberFilter; page: number; totalPages: number }) {
  if (totalPages <= 1) return null;
  const link = "press tap-target inline-flex items-center px-3 text-button";
  return (
    <nav aria-label="쪽" className="mt-3 flex items-center justify-center gap-2 tabular-nums">
      {page > 0 ? (
        <Link href={hrefOf(filter, page - 1)} className={link}>
          ‹ 이전
        </Link>
      ) : (
        <span aria-hidden className={`${link} text-muted opacity-40`}>
          ‹ 이전
        </span>
      )}
      <span className="text-meta text-muted">
        {page + 1} / {totalPages}
      </span>
      {page + 1 < totalPages ? (
        <Link href={hrefOf(filter, page + 1)} className={link}>
          다음 ›
        </Link>
      ) : (
        <span aria-hidden className={`${link} text-muted opacity-40`}>
          다음 ›
        </span>
      )}
    </nav>
  );
}
