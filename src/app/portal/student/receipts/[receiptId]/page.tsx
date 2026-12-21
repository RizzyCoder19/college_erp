import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { FeeRepository } from "@/lib/dal/feeRepository";
import { PrintableReceipt } from "@/components/modules/finance/PrintableReceipt";

export const instant = false;

async function StudentReceiptContent({ receiptId }: { receiptId: string }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?redirect=/portal/student/receipts/${encodeURIComponent(receiptId)}`);
  }
  if (user.role === "SYSTEM_ADMIN" || user.role === "ACADEMIC_ADMIN") {
    redirect(`/modules/finance/receipts/${encodeURIComponent(receiptId)}`);
  }
  if (user.role !== "STUDENT_VIEWER") {
    notFound();
  }
  if (!user.studentId) {
    return (
      <div className="min-h-screen bg-[#EDF2F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-xl border border-amber-200 p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-slate-900">Student Profile Not Linked</h1>
          <p className="text-sm text-slate-600">
            Your account is not linked to a student record. Please contact Academic Administration.
          </p>
          <Link
            href="/portal/student"
            className="inline-block px-4 py-2 rounded-lg bg-[#0B1528] text-white text-xs font-semibold"
          >
            Back to Portal
          </Link>
        </div>
      </div>
    );
  }

  const res = await FeeRepository.getReceiptById(receiptId);
  if (!res.success || !res.data) {
    notFound();
  }

  // Strict student self-scope: never expose another student's receipt
  if (res.data.student.id !== user.studentId) {
    redirect("/forbidden");
  }

  return (
    <PrintableReceipt
      receipt={res.data}
      backHref="/portal/student"
      backLabel="Back to Student Portal"
    />
  );
}

export default async function StudentReceiptPage({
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
      <StudentReceiptContent receiptId={receiptId} />
    </Suspense>
  );
}
