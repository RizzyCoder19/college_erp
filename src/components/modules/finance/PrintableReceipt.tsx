"use client";

import React from "react";
import Link from "next/link";
import type { PrintableReceiptData } from "@/lib/dal/feeRepository";
import { amountToWordsInr, formatInr } from "@/lib/utils/money";

interface PrintableReceiptProps {
  receipt: PrintableReceiptData;
  backHref: string;
  backLabel: string;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  UPI: "UPI / Instant Transfer",
  NEFT_RTGS: "NEFT / RTGS Bank Transfer",
  CHEQUE: "Account Payee Cheque",
  CASH: "Cash Counter",
  CARD: "Debit / Credit Card",
  DEMAND_DRAFT: "Demand Draft",
};

export function PrintableReceipt({
  receipt,
  backHref,
  backLabel,
}: PrintableReceiptProps) {
  const handlePrint = () => {
    window.print();
  };

  const formattedDate = new Date(receipt.paymentDate).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const amountWords = amountToWordsInr(receipt.amountPaid);
  const methodLabel =
    PAYMENT_METHOD_LABELS[receipt.paymentMethod] || receipt.paymentMethod || "";

  const isSettled =
    receipt.invoice.status === "PAID" ||
    (receipt.invoice.status !== "CANCELLED" && receipt.invoice.remainingBalance === 0);

  return (
    <div className="min-h-screen bg-[#E8EEF5] py-6 px-4 sm:px-6 print:bg-white print:p-0 print:min-h-0">
      {/* Screen-only Action Toolbar */}
      <div className="no-print max-w-[210mm] mx-auto mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-xs"
        >
          <span aria-hidden="true">←</span>
          {backLabel}
        </Link>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-600 hidden sm:inline">
            A4 Portrait · Read-only persisted record
          </span>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0B1528] hover:bg-[#16243E] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
          >
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* Formal A4 Institutional Receipt Sheet */}
      <article
        className="receipt-print-sheet max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-md overflow-hidden text-slate-900 print:border-slate-300 print:shadow-none"
        aria-label={`Official Fee Payment Receipt ${receipt.receiptNumber}`}
      >
        {/* Formal Double-Rule Institutional Top Bar */}
        <div className="h-2 w-full bg-[#0B1528] flex">
          <div className="w-28 h-full bg-[#D92534]" />
        </div>
        <div className="h-[1px] w-full bg-[#0B1528]/20" />

        <div className="px-7 py-7 sm:px-11 sm:py-10 space-y-7">
          {/* Masthead */}
          <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5 border-b-2 border-[#0B1528] pb-6">
            <div className="flex items-center gap-4 min-w-0">
              {/* Authentic pure graphical emblem in masthead */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/rpihm-emblem-only.png"
                alt="R.P. Institute of Hospitality & Management emblem"
                className="h-14 sm:h-16 w-auto object-contain shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D92534]">
                  Official Fee Payment Receipt
                </p>
                <h1 className="font-serif text-xl sm:text-[23px] font-bold tracking-tight leading-tight text-[#0B1528]">
                  R.P. Institute of Hospitality &amp; Management
                </h1>
              </div>
            </div>

            <div className="sm:text-right shrink-0 border-t border-slate-200 pt-3 sm:border-t-0 sm:pt-0 sm:border-l sm:border-slate-200 sm:pl-5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                Receipt Number
              </p>
              <p className="font-mono text-base sm:text-lg font-bold text-[#0B1528] tracking-tight">
                {receipt.receiptNumber}
              </p>
              <p className="text-xs text-slate-600">
                <span className="text-slate-400 uppercase text-[10px] tracking-wider mr-1.5">
                  Date
                </span>
                <span className="font-medium text-slate-800">{formattedDate}</span>
              </p>
            </div>
          </header>

          {/* Cancelled Invoice Notice (only if parent invoice was later cancelled) */}
          {receipt.invoice.status === "CANCELLED" && (
            <div className="border border-amber-400 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950">
              <strong className="uppercase tracking-wider text-[10px] mr-1.5">Notice:</strong>
              The associated invoice (<span className="font-mono">{receipt.invoice.invoiceNumber}</span>)
              is currently marked <strong>CANCELLED</strong>. This historical receipt remains preserved
              in institutional collection records.
            </div>
          )}

          {/* Document Body with Centered Logo-Only Watermark Layer */}
          <div className="relative isolate space-y-7">
            {/* Dedicated Logo-Only Watermark (NO text, NO initials, pure emblem) */}
            <div
              aria-hidden="true"
              className="receipt-watermark pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/rpihm-emblem-only.png"
                alt=""
                draggable={false}
                className="w-[260px] sm:w-[320px] h-auto max-h-[85%] object-contain opacity-[0.055] print:opacity-[0.06]"
              />
            </div>

            {/* Foreground Content Above Watermark */}
            <div className="relative z-10 space-y-7">
              {/* Structured Student & Payment Details (Document-style, no SaaS cards) */}
              <section className="grid grid-cols-1 sm:grid-cols-2 border-y border-slate-300 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                <div className="py-4 sm:pr-6 space-y-2.5">
                  <h2 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0B1528] pb-1 border-b border-slate-200">
                    Student Particulars
                  </h2>
                  <dl className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500 shrink-0">Student Name</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {receipt.student.fullName}
                      </dd>
                    </div>
                    {receipt.student.prn && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">PRN</dt>
                        <dd className="font-mono font-medium text-slate-900 text-right">
                          {receipt.student.prn}
                        </dd>
                      </div>
                    )}
                    {receipt.student.rollNumber && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Roll Number</dt>
                        <dd className="font-mono font-medium text-slate-900 text-right">
                          {receipt.student.rollNumber}
                        </dd>
                      </div>
                    )}
                    {receipt.student.programmeName && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Programme</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          {receipt.student.programmeName}
                        </dd>
                      </div>
                    )}
                    {receipt.student.semesterNumber !== null && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Semester</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          Semester {receipt.student.semesterNumber}
                        </dd>
                      </div>
                    )}
                    {receipt.invoice.academicYearName && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Academic Year</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          {receipt.invoice.academicYearName}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="py-4 sm:pl-6 space-y-2.5">
                  <h2 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0B1528] pb-1 border-b border-slate-200">
                    Payment Particulars
                  </h2>
                  <dl className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500 shrink-0">Invoice Number</dt>
                      <dd className="font-mono font-semibold text-slate-900 text-right">
                        {receipt.invoice.invoiceNumber}
                      </dd>
                    </div>
                    {receipt.invoice.structureName && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Fee Structure</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          {receipt.invoice.structureName}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500 shrink-0">Payment Date</dt>
                      <dd className="font-medium text-slate-900 text-right">{formattedDate}</dd>
                    </div>
                    {methodLabel && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Payment Method</dt>
                        <dd className="font-medium text-slate-900 text-right">{methodLabel}</dd>
                      </div>
                    )}
                    {receipt.transactionReference && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Transaction Ref.</dt>
                        <dd className="font-mono font-medium text-slate-900 text-right break-all">
                          {receipt.transactionReference}
                        </dd>
                      </div>
                    )}
                    {receipt.payerName && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Payer Name</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          {receipt.payerName}
                        </dd>
                      </div>
                    )}
                    {receipt.remarks && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500 shrink-0">Remarks</dt>
                        <dd className="text-slate-700 text-right">{receipt.remarks}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </section>

              {/* Fee Breakdown Table */}
              {receipt.invoice.feeHeads.length > 0 && (
                <section className="space-y-2 break-inside-avoid">
                  <h2 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0B1528]">
                    Fee Structure Breakdown
                  </h2>
                  <div className="border border-slate-300">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#0B1528] text-white uppercase tracking-[0.12em] text-[10px]">
                          <th className="text-left py-2.5 px-4 font-semibold w-10">#</th>
                          <th className="text-left py-2.5 px-2 font-semibold">
                            Fee Head Description
                          </th>
                          <th className="text-right py-2.5 px-4 font-semibold whitespace-nowrap">
                            Amount (INR)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-transparent">
                        {receipt.invoice.feeHeads.map((head, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 px-4 text-slate-400 font-mono align-top">
                              {String(idx + 1).padStart(2, "0")}
                            </td>
                            <td className="py-2.5 px-2 text-slate-800 leading-snug align-top">
                              {head.headName}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap align-top">
                              {formatInr(head.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[#0B1528] bg-slate-50/70">
                          <td colSpan={2} className="py-2.5 px-4 font-bold text-[#0B1528] text-xs uppercase tracking-wider">
                            Total Invoice Demand
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#0B1528] text-sm whitespace-nowrap">
                            {formatInr(receipt.invoice.totalDemand)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>
              )}

              {/* Payment Confirmation Focal Point */}
              <section className="break-inside-avoid border border-slate-300 border-l-4 border-l-[#0B1528] bg-white/80 p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D92534]">
                      Payment Confirmation · This Receipt
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      Amount Received (Receipt {receipt.receiptNumber})
                    </p>
                    {amountWords && (
                      <p className="text-xs italic text-slate-600 leading-relaxed pt-0.5">
                        {amountWords}
                      </p>
                    )}
                  </div>
                  <p className="font-mono text-3xl sm:text-[34px] font-bold text-[#0B1528] tabular-nums tracking-tight whitespace-nowrap">
                    {formatInr(receipt.amountPaid)}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                      Invoice Demand
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 text-sm">
                      {formatInr(receipt.invoice.totalDemand)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                      Cumulative Paid on Invoice
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 text-sm">
                      {formatInr(receipt.invoice.totalPaidOnInvoice)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                      Remaining Balance
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#0B1528] text-sm">
                      {receipt.invoice.status === "CANCELLED"
                        ? "₹0.00 (Cancelled)"
                        : isSettled
                          ? "₹0.00 (Settled)"
                          : formatInr(receipt.invoice.remainingBalance)}
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Formal Footer (No fabricated signatures, seals, GSTIN, bank details, or contact info) */}
          <footer className="pt-4 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-slate-600">
            <p>
              System-generated receipt linked to persisted record{" "}
              <span className="font-mono font-semibold text-[#0B1528]">
                {receipt.receiptNumber}
              </span>
              . No manual signature is depicted on this system record.
            </p>
            <span className="inline-flex items-center px-2.5 py-0.5 border border-slate-400 text-[10px] font-bold uppercase tracking-wider text-[#0B1528] self-start sm:self-auto whitespace-nowrap">
              Invoice Status: {receipt.invoice.status}
            </span>
          </footer>
        </div>

        {/* Bottom Subtle Navy Hairline */}
        <div className="h-1 w-full bg-[#0B1528]" />
      </article>
    </div>
  );
}
