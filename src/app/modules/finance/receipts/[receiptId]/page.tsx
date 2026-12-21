import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { FeeRepository } from "@/lib/dal/feeRepository";
import { PrintableReceipt } from "@/components/modules/finance/PrintableReceipt";

export const instant = false;

async function FinanceReceiptContent({ receiptId }: { receiptId: string }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?redirect=/modules/finance/receipts/${encodeURIComponent(receiptId)}`);
  }
  if (user.role === "STUDENT_VIEWER") {
    redirect(`/portal/student/receipts/${encodeURIComponent(receiptId)}`);
  }
  if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
    redirect("/forbidden");
  }

  const res = await FeeRepository.getReceiptById(receiptId);
  if (!res.success || !res.data) {
    notFound();
  }

  return (
    <PrintableReceipt
      receipt={res.data}
      backHref="/modules/finance?tab=payments"
      backLabel="Back to Finance"
    />
  );
}

export default async function FinanceReceiptPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#EDF2F7] flex items-center justify-center text-sm text-slate-500">
          Loading receipt...
        </div>
      }
    >
      <FinanceReceiptContent receiptId={receiptId} />
    </Suspense>
  );
}
