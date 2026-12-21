"use client";

import React, { useState, useEffect, useCallback, useTransition } from "react";
import Link from "next/link";
import {
  getFinanceInvoicesAction,
  cancelStudentInvoiceAction,
  InvoiceDirectoryItem,
} from "@/lib/actions/fees";
import { formatInr } from "@/lib/utils/money";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";

interface AcademicYearOption {
  id: string;
  name: string;
  code: string;
}

interface FinanceInvoicesTabProps {
  academicYears: AcademicYearOption[];
  onRecordPaymentForInvoice: (invoice: InvoiceDirectoryItem) => void;
  onDataChanged: () => void;
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "PARTIALLY_PAID":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "OVERDUE":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "CANCELLED":
      return "bg-slate-200 text-slate-700 border-slate-300 line-through";
    default:
      return "bg-blue-50 text-blue-800 border-blue-200";
  }
}

export function FinanceInvoicesTab({
  academicYears,
  onRecordPaymentForInvoice,
  onDataChanged,
}: FinanceInvoicesTabProps) {
  const { selectedYear } = useAcademicYear();
  const [invoices, setInvoices] = useState<InvoiceDirectoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [academicYearId, setAcademicYearId] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  useEffect(() => {
    if (selectedYear?.id) {
      setAcademicYearId(selectedYear.id);
    }
  }, [selectedYear?.id]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDirectoryItem | null>(null);

  const [cancelTarget, setCancelTarget] = useState<InvoiceDirectoryItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getFinanceInvoicesAction({
        search: search.trim() || undefined,
        academicYearId: academicYearId !== "ALL" ? academicYearId : undefined,
        status: statusFilter !== "ALL" ? statusFilter : undefined,
      });
      if (res.success && res.data) {
        setInvoices(res.data);
      } else {
        setError(res.error || "Failed to load student invoices.");
      }
    } catch {
      setError("Unexpected error while loading invoices.");
    } finally {
      setLoading(false);
    }
  }, [search, academicYearId, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchInvoices();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchInvoices]);

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      setFeedback({ type: "error", text: "Please provide a reason for cancelling this invoice." });
      return;
    }
    startTransition(async () => {
      const res = await cancelStudentInvoiceAction(cancelTarget.id, cancelReason.trim());
      if (res.success && res.data) {
        setFeedback({
          type: "success",
          text: `Invoice ${res.data.invoiceNumber} has been marked CANCELLED.`,
        });
        setCancelTarget(null);
        setCancelReason("");
        setSelectedInvoice(null);
        await fetchInvoices();
        onDataChanged();
      } else {
        setFeedback({
          type: "error",
          text: res.error || "Unable to cancel invoice.",
        });
      }
    });
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
        <div className="flex-1">
          <label htmlFor="invoice-search" className="sr-only">
            Search invoices
          </label>
          <input
            id="invoice-search"
            type="text"
            placeholder="Search by invoice number, student name, PRN, or roll number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:border-[#1657D9] outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Filter by academic year"
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="ALL">All Academic Years</option>
            {academicYears.map((ay) => (
              <option key={ay.id} value={ay.id}>
                {ay.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by invoice status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
            <option value="PAID">PAID</option>
            <option value="OVERDUE">OVERDUE</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
          <h2 className="text-sm font-bold text-[#0B1528]">Student Invoices</h2>
          <span className="text-xs font-medium text-slate-500">
            {loading ? "Loading..." : `${invoices.length} record${invoices.length === 1 ? "" : "s"}`}
          </span>
        </div>

        {error ? (
          <div className="p-8 text-center text-sm text-rose-700">{error}</div>
        ) : loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading student invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <p className="text-sm font-semibold text-slate-700">No invoices match your filters</p>
            <p className="text-xs text-slate-500">
              Try clearing your search or status filter, or issue invoices from Fee Structures or Student Ledgers.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Invoice No.</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Academic Year</th>
                  <th className="py-3 px-4 text-right">Demand</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const canPay =
                    inv.status !== "CANCELLED" &&
                    inv.status !== "PAID" &&
                    inv.outstandingBalance > 0;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1528] whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 text-xs">{inv.studentName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {inv.prn} · {inv.programmeCode}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {inv.academicYearCode || inv.academicYearName || "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 whitespace-nowrap">
                        {formatInr(inv.totalDemand)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-emerald-700 whitespace-nowrap">
                        {formatInr(inv.totalPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {inv.status === "CANCELLED" ? "₹0.00" : formatInr(inv.outstandingBalance)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass(
                            inv.status
                          )}`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="text-xs font-medium text-[#1657D9] hover:underline cursor-pointer"
                        >
                          Details
                        </button>
                        {canPay && (
                          <button
                            type="button"
                            onClick={() => onRecordPaymentForInvoice(inv)}
                            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Pay
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invoice Detail Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Invoice Details
                </p>
                <h3 className="text-lg font-mono font-bold text-[#0B1528]">
                  {selectedInvoice.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedInvoice.studentName} ({selectedInvoice.prn}) ·{" "}
                  {selectedInvoice.academicYearName}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadgeClass(
                  selectedInvoice.status
                )}`}
              >
                {selectedInvoice.status}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 block">Demand</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {formatInr(selectedInvoice.totalDemand)}
                </span>
              </div>
              <div className="rounded-lg bg-emerald-50/60 border border-emerald-200 p-3">
                <span className="text-emerald-700 block">Paid</span>
                <span className="font-mono font-bold text-emerald-800 text-sm">
                  {formatInr(selectedInvoice.totalPaid)}
                </span>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 block">Active Outstanding</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {selectedInvoice.status === "CANCELLED"
                    ? "₹0.00"
                    : formatInr(selectedInvoice.outstandingBalance)}
                </span>
              </div>
            </div>

            {selectedInvoice.feeHeads.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Fee Structure: {selectedInvoice.structureName}
                </h4>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {selectedInvoice.feeHeads.map((h, idx) => (
                    <div key={idx} className="flex justify-between px-3 py-2">
                      <span className="text-slate-700">{h.headName}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatInr(h.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Linked Receipts ({selectedInvoice.receipts.length})
              </h4>
              {selectedInvoice.receipts.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No payments recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {selectedInvoice.receipts.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#0B1528]">
                          {r.receiptNumber}
                        </span>
                        <span className="text-slate-500 ml-2">
                          {new Date(r.paymentDate).toLocaleDateString("en-IN")} · {r.paymentMethod}
                        </span>
                        <div className="text-[11px] font-mono text-slate-500">
                          Ref: {r.transactionReference}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-emerald-700">
                          {formatInr(r.amountPaid)}
                        </span>
                        <Link
                          href={`/modules/finance/receipts/${r.id}`}
                          className="px-2.5 py-1 rounded bg-white border border-slate-300 text-[#1657D9] font-semibold hover:bg-blue-50"
                        >
                          Print Receipt
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <div className="flex items-center gap-2">
                {selectedInvoice.status !== "CANCELLED" &&
                  selectedInvoice.status !== "PAID" &&
                  selectedInvoice.outstandingBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const inv = selectedInvoice;
                        setSelectedInvoice(null);
                        onRecordPaymentForInvoice(inv);
                      }}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Record Payment
                    </button>
                  )}
                {selectedInvoice.status !== "CANCELLED" &&
                  selectedInvoice.receiptCount === 0 && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(selectedInvoice)}
                      className="px-4 py-2 rounded-lg border border-rose-300 text-[#D92534] hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                    >
                      Cancel Invoice
                    </button>
                  )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Invoice Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-rose-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B1528]">
              Cancel Invoice {cancelTarget.invoiceNumber}?
            </h3>
            <p className="text-xs text-slate-600">
              Cancelled invoices remain permanently in the historical record and are excluded from
              active demand, outstanding balances, and defaulters. They cannot accept payments.
            </p>
            <div>
              <label
                htmlFor="cancel-reason"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Cancellation Reason (Required for Audit)
              </label>
              <textarea
                id="cancel-reason"
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="State reason for cancellation..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelTarget(null);
                  setCancelReason("");
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Keep Active
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmCancel}
                className="px-4 py-1.5 rounded-lg bg-[#D92534] hover:bg-[#B91C2A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isPending ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
