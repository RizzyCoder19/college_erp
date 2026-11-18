import { Suspense } from "react";
import { forbidden, notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth/guards";
import { hasModuleAccess, isExcludedModule } from "@/lib/auth/roles";
import { AppShell } from "@/components/layout/AppShell";
import { ModulePlaceholder } from "@/components/modules/ModulePlaceholder";
import { MODULES_LIST } from "@/data/mockData";

// This protected route must complete authentication and role checks before response streaming.
export const instant = false;

interface PageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (isExcludedModule(slug)) {
    return {
      title: "Module Not Found | RPIHM CampusOS",
    };
  }
  const moduleData = MODULES_LIST.find((m) => m.slug === slug);

  if (!moduleData) {
    return {
      title: "Module Not Found | RPIHM CampusOS",
    };
  }

  return {
    title: moduleData.title + " | RPIHM CampusOS ERP",
    description: moduleData.description,
  };
}

type ModuleData = (typeof MODULES_LIST)[number];

function ModuleContent({ moduleData }: { moduleData: ModuleData }) {
  return (
    <AppShell>
      <ModulePlaceholder module={moduleData} />
    </AppShell>
  );
}

export default async function ModulePage({ params }: PageProps) {
  const { slug } = await params;

  // Enforce institutional exclusion of library, hostel, and transport before authentication
  if (isExcludedModule(slug)) {
    notFound();
  }

  // Resolve missing module routes before authentication so they retain 404 semantics.
  const moduleData = MODULES_LIST.find((module) => module.slug === slug);
  if (!moduleData) {
    notFound();
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (!hasModuleAccess(user.role, slug)) {
    if (user.role === "STUDENT_VIEWER" || user.role === "FACULTY_MEMBER") {
      notFound();
    }
    forbidden();
  }

  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-xs text-slate-500 shadow-xs">
          <span className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-[#1657D9] animate-pulse"></span>
            <span className="text-slate-600 font-medium">Loading RPIHM module console...</span>
          </span>
        </div>
      }
    >
      <ModuleContent moduleData={moduleData} />
    </Suspense>
  );
}
