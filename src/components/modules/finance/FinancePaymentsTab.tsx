"use client";

import React, { useState, useEffect, useCallback, useTransition } from "react";
import Link from "next/link";
import {
  getFinanceReceiptsAction,
  getFinanceInvoicesAction,
  recordFeePaymentAction,
  ReceiptDirectoryItem,
  InvoiceDirectoryItem,
} from "@/lib/actions/fees";
import { formatInr } from "@/lib/utils/money";

interface FinancePaymentsTabProps {
  preselectedInvoiceId?: string;
  onClearPreselected?: () => void;
  onDataChanged: () => void;
}

type PaymentMethod = "UPI" | "NEFT_RTGS" | "CHEQUE" | "CASH" | "CARD" | "DEMAND_DRAFT";

export function FinancePaymentsTab({
  preselectedInvoiceId,
  onClearPreselected,
  onDataChanged,
}: FinancePaymentsTabProps) {
  const [receipts, setReceipts] = useState<ReceiptDirectoryItem[]>([]);
  const [eligibleInvoices, setEligibleInvoices] = useState<InvoiceDirectoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payment Form State
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(preselectedInvoiceId || "");
  const [amountPaid, setAmountPaid] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [txnRef, setTxnRef] = useState("");
  const [payerName, setPayerName] = useState("");
  const [remarks, setRemarks] = useState("");
  const [formFeedback, setFormFeedback] = useState<{
    type: "success" | "error";
    text: string;
    receiptId?: string;
    receiptNumber?: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const loadReceiptsAndInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recRes, invRes] = await Promise.all([
        getFinanceReceiptsAction({
          search: search.trim() || undefined,
          paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
        }),
        getFinanceInvoicesAction(),
      ]);

      if (recRes.success && recRes.data) {
        setReceipts(recRes.data);
      } else {
        setError(recRes.error || "Failed to load payment receipts.");
      }

      if (invRes.success && invRes.data) {
        const eligible = invRes.data.filter(
          (i) => i.status !== "CANCELLED" && i.status !== "PAID" && i.outstandingBalance > 0
        );
        setEligibleInvoices(eligible);
      }
    } catch {
      setError("Unexpected error loading payment records.");
    } finally {
      setLoading(false);
    }
  }, [search, methodFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadReceiptsAndInvoices();
    }, 200);
    return () => clearTimeout(t);
  }, [loadReceiptsAndInvoices]);

  useEffect(() => {
    if (preselectedInvoiceId) {
      setSelectedInvoiceId(preselectedInvoiceId);
      const found = eligibleInvoices.find((i) => i.id === preselectedInvoiceId);
      if (found) {
        setAmountPaid(String(found.outstandingBalance));
      }
    }
  }, [preselectedInvoiceId, eligibleInvoices]);

  const activeInvoice = eligibleInvoices.find((i) => i.id === selectedInvoiceId) || null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) {
      setFormFeedback({
        type: "error",
        text: "Please select an eligible active invoice before recording payment.",
      });
      return;
    }
    const numericAmount = Number(amountPaid);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormFeedback({ type: "error", text: "Enter a valid positive payment amount." });
      return;
    }
    if (numericAmount > activeInvoice.outstandingBalance) {
      setFormFeedback({
        type: "error",
        text: `Amount exceeds remaining balance (${formatInr(activeInvoice.outstandingBalance)}).`,
      });
      return;
    }
    if (!txnRef.trim()) {
      setFormFeedback({
        type: "error",
        text: "Transaction reference (UTR / Cheque / Voucher ID) is required.",
      });
      return;
    }

    startTransition(async () => {
      const res = await recordFeePaymentAction({
        invoiceId: activeInvoice.id,
        amountPaid: numericAmount,
        paymentMethod,
        transactionReference: txnRef.trim(),
        payerName: payerName.trim() || undefined,
        remarks: remarks.trim() || undefined,
      });

      if (res.success && res.data) {
        setFormFeedback({
          type: "success",
          text: `Payment recorded. Receipt ${res.data.receipt.receiptNumber} issued for ${formatInr(
            res.data.amountPaid
          )}.`,
          receiptId: res.data.receipt.id,
          receiptNumber: res.data.receipt.receiptNumber,
        });
        setTxnRef("");
        setPayerName("");
        setRemarks("");
        setAmountPaid("");
        setSelectedInvoiceId("");
        if (onClearPreselected) onClearPreselected();
        await loadReceiptsAndInvoices();
        onDataChanged();
      } else {
        setFormFeedback({
          type: "error",
          text: res.error || "Failed to record payment.",
        });
      }
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Payment Recording Form */}
      <section className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-sm font-bold text-[#0B1528]">Record Payment</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Only active unpaid or partially paid invoices are eligible.
          </p>
        </div>

        {formFeedback && (
          <div
            className={`rounded-lg border p-3 text-xs space-y-2 ${
              formFeedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <p>{formFeedback.text}</p>
            {formFeedback.receiptId && (
              <Link
                href={`/modules/finance/receipts/${formFeedback.receiptId}`}
                className="inline-block px-3 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
              >
                Print Receipt {formFeedback.receiptNumber}
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label htmlFor="pay-invoice" className="block font-medium text-slate-700 mb-1">
              Eligible Invoice
            </label>
            <select
              id="pay-invoice"
              value={selectedInvoiceId}
              onChange={(e) => {
                setSelectedInvoiceId(e.target.value);
                const found = eligibleInvoices.find((i) => i.id === e.target.value);
                setAmountPaid(found ? String(found.outstandingBalance) : "");
              }}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
            >
              <option value="">-- Select Eligible Invoice --</option>
              {eligibleInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoiceNumber} — {inv.studentName} (Due: {formatInr(inv.outstandingBalance)})
                </option>
              ))}
            </select>
          </div>

          {activeInvoice && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 grid grid-cols-3 gap-2 text-[11px]">
              <div>
                <span className="text-slate-500 block">Demand</span>
                <span className="font-mono font-bold text-slate-900">
                  {formatInr(activeInvoice.totalDemand)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Paid</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatInr(activeInvoice.totalPaid)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Due</span>
                <span className="font-mono font-bold text-[#0B1528]">
                  {formatInr(activeInvoice.outstandingBalance)}
                </span>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="pay-amount" className="block font-medium text-slate-700 mb-1">
              Payment Amount (INR)
            </label>
            <input
              id="pay-amount"
              type="number"
              min="0.01"
              step="0.01"
              max={activeInvoice?.outstandingBalance}
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              disabled={!activeInvoice}
              required
              placeholder="0.00"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pay-method" className="block font-medium text-slate-700 mb-1">
              Payment Method
            </label>
            <select
              id="pay-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="UPI">UPI / Instant Transfer</option>
              <option value="NEFT_RTGS">NEFT / RTGS Bank Transfer</option>
              <option value="CHEQUE">Account Payee Cheque</option>
              <option value="CASH">Cash Counter</option>
              <option value="CARD">Debit / Credit Card</option>
              <option value="DEMAND_DRAFT">Demand Draft</option>
            </select>
          </div>

          <div>
            <label htmlFor="pay-ref" className="block font-medium text-slate-700 mb-1">
              Transaction Reference / UTR / Cheque No.
            </label>
            <input
              id="pay-ref"
              type="text"
              value={txnRef}
              onChange={(e) => setTxnRef(e.target.value)}
              required
              placeholder="Unique payment reference"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>

          <div>
            <label htmlFor="pay-payer" className="block font-medium text-slate-700 mb-1">
              Payer Name (Optional)
            </label>
            <input
              id="pay-payer"
              type="text"
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="pay-remarks" className="block font-medium text-slate-700 mb-1">
              Remarks (Optional)
            </label>
            <input
              id="pay-remarks"
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={isPending || !activeInvoice}
            className="w-full py-2.5 rounded-lg bg-[#1657D9] hover:bg-[#1248B8] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold transition cursor-pointer"
          >
            {isPending ? "Recording Payment..." : "Record Payment & Issue Receipt"}
          </button>
        </form>
      </section>

      {/* Persisted Receipts Register */}
      <section className="lg:col-span-8 space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Search payment receipts"
            placeholder="Search by receipt no., invoice no., student, PRN, or reference..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <select
            aria-label="Filter by payment method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="ALL">All Methods</option>
            <option value="UPI">UPI</option>
            <option value="NEFT_RTGS">NEFT_RTGS</option>
            <option value="CHEQUE">CHEQUE</option>
            <option value="CASH">CASH</option>
            <option value="CARD">CARD</option>
            <option value="DEMAND_DRAFT">DEMAND_DRAFT</option>
          </select>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <h2 className="text-sm font-bold text-[#0B1528]">Payments &amp; Receipts Register</h2>
            <span className="text-xs text-slate-500">
              {loading ? "Loading..." : `${receipts.length} receipt${receipts.length === 1 ? "" : "s"}`}
            </span>
          </div>

          {error ? (
            <div className="p-8 text-center text-sm text-rose-700">{error}</div>
          ) : loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading receipts...</div>
          ) : receipts.length === 0 ? (
            <div className="p-10 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-700">No payment receipts found</p>
              <p className="text-xs text-slate-500">
                Recorded payments will appear here with printable A4 receipts.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Receipt No.</th>
                    <th className="py-3 px-4">Student / Invoice</th>
                    <th className="py-3 px-4">Method &amp; Ref</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#0B1528] whitespace-nowrap">
                        {r.receiptNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-xs text-slate-900">{r.studentName}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {r.invoiceNumber}
                          {r.invoiceStatus === "CANCELLED" && (
                            <span className="ml-1.5 text-amber-700 font-semibold">(Cancelled Inv.)</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-700">{r.paymentMethod}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate max-w-[160px]">
                          {r.transactionReference}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(r.paymentDate).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-emerald-700 whitespace-nowrap">
                        {formatInr(r.amountPaid)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          href={`/modules/finance/receipts/${r.id}`}
                          className="inline-flex px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-[#1657D9] hover:bg-blue-50"
                        >
                          View / Print
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
