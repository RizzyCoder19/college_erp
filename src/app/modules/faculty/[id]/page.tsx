import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth/guards";
import { hasModuleAccess } from "@/lib/auth/roles";
import { AppShell } from "@/components/layout/AppShell";
import { FacultyDossierView } from "@/components/modules/faculty/FacultyDossierView";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Faculty Dossier (${id}) | RPIHM CampusOS ERP`,
    description: "Institutional faculty profile, multi-year teaching assignments, timetable, and workload.",
  };
}

async function AuthenticatedFacultyDossier({ params }: PageProps) {
  await connection();
  const { id } = await params;

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  // Strictly enforce RBAC:
  // - SYSTEM_ADMIN / ACADEMIC_ADMIN: permitted via faculty module access
  // - FACULTY_MEMBER: self-only access to their own profile dossier
  // - STUDENT_VIEWER: denied (redirect to /forbidden)
  const isAdmin = hasModuleAccess(user.role, "faculty");
  const isSelfFaculty = user.role === "FACULTY_MEMBER" && Boolean(user.staffId) && user.staffId === id;

  if (!isAdmin && !isSelfFaculty) {
    redirect("/forbidden");
  }

  return (
    <AppShell>
      <FacultyDossierView staffId={id} />
    </AppShell>
  );
}

export default function FacultyDossierPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-xs text-slate-500 shadow-xs">
          <span className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-[#1657D9] animate-pulse" />
            <span className="text-slate-600 font-medium">Loading Faculty Dossier...</span>
          </span>
        </div>
      }
    >
      <AuthenticatedFacultyDossier {...props} />
    </Suspense>
  );
}
