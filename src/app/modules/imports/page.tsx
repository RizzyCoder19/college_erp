import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/roles";
import { AppShell } from "@/components/layout/AppShell";
import { ImportWorkspace } from "@/components/modules/imports/ImportWorkspace";

export const instant = false;

async function AuthenticatedImportWorkspace() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canStudentImport = user.role === "SYSTEM_ADMIN" || hasPermission(user.role, "MANAGE_ACADEMICS");
  const canFacultyImport = user.role === "SYSTEM_ADMIN";
  if (!canStudentImport && !canFacultyImport) redirect("/");
  return <AppShell><ImportWorkspace canStudentImport={canStudentImport} canFacultyImport={canFacultyImport} /></AppShell>;
}

export default function ImportWorkspacePage() {
  return <Suspense fallback={<main className="p-8 text-sm text-slate-500">Loading import workspace…</main>}><AuthenticatedImportWorkspace /></Suspense>;
}
