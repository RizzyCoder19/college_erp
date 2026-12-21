import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth/guards";
import { AppShell } from "@/components/layout/AppShell";
import { HelpSupportView } from "@/components/modules/help/HelpSupportView";

export const metadata: Metadata = {
  title: "Help & Support | RPIHM CampusOS ERP",
  description:
    "Searchable guides, role instructions, FAQs, and troubleshooting for RPIHM CampusOS.",
};

export default async function HelpSupportPage() {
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
