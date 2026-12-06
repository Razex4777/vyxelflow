/**
 * PaymentHistoryTable.tsx
 * Displays the user's payment history with status badges and invoice download.
 */

import { Receipt, Download, XCircle, AlertCircle } from 'lucide-react';
import { usePaymentHistory } from '../../../../../services/billing/hooks/usePaymentHistory';
import { generateInvoicePDF, buildInvoiceData } from '../../../../../services/billing/invoice';
import { supabase } from '../../../../../supabase';
import type { PaymentHistoryRecord } from '../../../../../services/billing/types';
import { cn } from '../../../../../utils/cn';

/** Status badge config to mimic premium mockup styles */
const STATUS_CONFIG: Record<string, { color: string; bg: string; border: string; label: string }> = {
    paid: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', label: 'Paid' },
    pending: { color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20', label: 'Pending' },
    failed: { color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20', label: 'Failed' },
    expired: { color: 'text-neutral-400', bg: 'bg-neutral-500/10', border: 'border-neutral-500/20', label: 'Expired' },
    canceled: { color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20', label: 'Cancelled' },
};

/** Format date closer to mockup: "Apr 14, 2004" */
function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

/** Handle invoice PDF download for a paid payment record. */
async function handleDownload(payment: PaymentHistoryRecord): Promise<void> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            alert('You must be signed in to download invoices.');
            return;
        }

        const { data: profile } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .single() as { data: { full_name: string } | null };

        const invoiceData = buildInvoiceData(
            payment,
            payment.plan_name || 'Unknown',
            profile?.full_name || user.email || 'Customer',
            user.email || ''
        );

        await generateInvoicePDF(invoiceData);
    } catch (err) {
        console.error('[invoice] Download failed:', err);
        alert('Failed to generate invoice. Please try again.');
    }
}

const PaymentHistoryTable = () => {
    const { payments, loading, error, removePayment } = usePaymentHistory();

    if (loading) {
        return (
            <div className="bg-[#141416] rounded-xl overflow-hidden border border-white/[0.04] shadow-sm animate-pulse">
                <div className="h-[46px] bg-neutral-800/40 border-b border-white/[0.04]" />
                {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 border-b border-neutral-800/60 p-4">
                        <div className="flex justify-between items-center w-full h-full">
                            <div className="w-1/4 h-5 bg-white/5 rounded-md" />
                            <div className="w-1/6 h-5 bg-white/5 rounded-md" />
                            <div className="w-1/6 h-5 bg-white/5 rounded-md" />
                            <div className="w-1/6 h-5 bg-white/5 rounded-md" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (error) {
        return (
            <div className="bg-[#1c1c1f] rounded-xl border border-white/[0.04] p-6 text-center">
                <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-3" />
                <p className="text-sm text-red-400">{error}</p>
            </div>
        );
    }

    if (payments.length === 0) {
        return (
            <div className="bg-[#1c1c1f] rounded-xl border border-white/[0.04] p-10 text-center">
                <Receipt className="w-10 h-10 text-neutral-600 mx-auto mb-3" />
                <p className="text-sm text-neutral-400 font-medium">No payment history yet</p>
                <p className="text-xs text-neutral-500 mt-1">
                    Your payment records will appear here after your first transaction.
                </p>
            </div>
        );
    }

    return (
        <div className="bg-[#141416] rounded-xl overflow-hidden border border-white/[0.04] shadow-sm">
            {/* Table Header mimicking the mockup */}
            <div className="hidden sm:grid grid-cols-12 gap-4 px-6 py-3.5 bg-neutral-800/40 text-[13px] font-medium text-neutral-400 border-b border-white/[0.04]">
                <div className="col-span-4 flex items-center gap-2">
                    <span className="cursor-default">Invoice</span>
                </div>
                <div className="col-span-3">
                    <span className="cursor-default">Date</span>
                </div>
                <div className="col-span-2">
                    <span className="cursor-default">Amount</span>
                </div>
                <div className="col-span-2">
                    <span className="cursor-default">Status</span>
                </div>
                <div className="col-span-1 text-right">
                </div>
            </div>

            {/* Rows */}
            <div className="divide-y divide-white/[0.04] bg-[#1c1c1f]/30">
                {payments.map((payment) => {
                    const statusKey = payment.status.toLowerCase();
                    const status = STATUS_CONFIG[statusKey] || STATUS_CONFIG.pending;

                    return (
                        <div
                            key={payment.id}
                            className="grid grid-cols-12 gap-4 px-6 py-4 items-center transition-colors hover:bg-white/[0.02]"
                        >
                            <div className="col-span-4 flex items-center gap-3">
                                {/* Small icon block instead of raw text */}
                                <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                                    <Receipt className="w-4 h-4 text-neutral-400" />
                                </div>
                                <div className="truncate">
                                    <p className="text-[13px] font-bold text-white truncate">
                                        {payment.plan_name || 'Vyxel Flow Plan'}
                                    </p>
                                    <p className="text-[11px] text-neutral-500 font-medium font-mono truncate">
                                        #{payment.id.split('-')[0]}
                                    </p>
                                </div>
                            </div>

                            <div className="col-span-3">
                                <p className="text-[13px] text-neutral-300">
                                    {formatDate(payment.created_at)}
                                </p>
                            </div>

                            <div className="col-span-2">
                                <p className="text-[13px] font-bold text-white font-mono">
                                    {payment.amount.toLocaleString('fr-DZ', { style: 'currency', currency: 'DZD' })}
                                </p>
                            </div>

                            <div className="col-span-2">
                                <span className={cn(
                                    'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black tracking-wider uppercase border',
                                    status.bg,
                                    status.color,
                                    status.border
                                )}>
                                    {status.label}
                                </span>
                            </div>

                            <div className="col-span-1 flex justify-end">
                                {statusKey === 'paid' ? (
                                    <button
                                        onClick={() => handleDownload(payment)}
                                        className="p-1.5 text-neutral-500 hover:text-white transition-colors rounded-lg hover:bg-white/5"
                                        title="Download Invoice PDF"
                                    >
                                        <Download className="w-4 h-4" />
                                    </button>
                                ) : statusKey === 'pending' ? (
                                    <button
                                        onClick={() => removePayment(payment.id)}
                                        className="p-1.5 text-red-500/70 hover:text-red-400 transition-colors rounded-lg hover:bg-red-500/10"
                                        title="Cancel Payment"
                                    >
                                        <XCircle className="w-4 h-4" />
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default PaymentHistoryTable;
