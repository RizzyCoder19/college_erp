import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth/guards";
import { AppShell } from "@/components/layout/AppShell";
import { HelpSupportView } from "@/components/modules/help/HelpSupportView";

// Protected route must complete authentication before response streaming.
export const instant = false;

export const metadata: Metadata = {
  title: "Help & Support | RPIHM CampusOS ERP",
  description:
    "Searchable guides, role instructions, FAQs, and troubleshooting for RPIHM CampusOS.",
};

async function AuthenticatedHelpSupport() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell>
      <HelpSupportView />
    </AppShell>
  );
}

export default function HelpSupportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center text-xs text-slate-500">
          <span className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-[#1657D9] animate-pulse" />
            <span>Verifying institutional session...</span>
          </span>
        </div>
      }
    >
      <AuthenticatedHelpSupport />
    </Suspense>
  );
}
