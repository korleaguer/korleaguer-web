import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readAdminDashboard } from "@/lib/admin";
import Dashboard from "@/components/admin/Dashboard";
import ReloadButton from "@/components/ReloadButton";
import StateNotice from "@/components/StateNotice";

export const metadata: Metadata = { title: "관리자 대시보드" };

export default async function AdminDashboardPage() {
  const result = await readAdminDashboard();
  if (result.state === "denied") notFound();
  if (result.state === "error") {
    return <StateNotice alert level={1} emoji="😵" title="대시보드를 불러오지 못했어요" action={<ReloadButton />} />;
  }
  return <Dashboard dashboard={result.dashboard} />;
}
