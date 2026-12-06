import { useState, useEffect, useCallback } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import API from '../api/axios';
import Header from '../components/Layout/Header';
import Modal from '../components/Common/Modal';
import { toast } from 'react-toastify';
import { useAuth } from '../hooks/useAuth';
import { hasPermission } from '../utils/permissions';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Scale,
  Eye,
  Clock,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';

const reasonLabels = {
  incorrect_amount: 'Incorrect Amount',
  already_paid: 'Already Paid',
  unknown_entry: 'Unknown Entry',
  wrong_item: 'Wrong Item / Bill',
  other: 'Other Issue',
};

const statusBadges = {
  open: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  under_review: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  resolved_adjusted: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  resolved_rejected: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export default function DisputesAndVerificationPage() {
  const outletCtx = useOutletContext();
  const [sidebarOpen, setSidebarOpen] = Array.isArray(outletCtx) ? outletCtx : [false, () => {}];
  const { user } = useAuth();
  const canEditLedger = hasPermission(user, 'canEditLedger');

  const [activeTab, setActiveTab] = useState('disputes'); // 'disputes' | 'verification'
  const [disputes, setDisputes] = useState([]);
  const [flaggedPayments, setFlaggedPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedDispute, setSelectedDispute] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewImg, setPreviewImg] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const res = await API.get('/disputes');
      if (res.data?.success) {
        setDisputes(res.data.data?.disputes || []);
        setFlaggedPayments(res.data.data?.flaggedPayments || []);
      }
    } catch {
      toast.error('Failed to load disputes & flagged payments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleResolveDispute = async (status) => {
    if (!selectedDispute) return;
    setSubmitting(true);
    try {
      const res = await API.put(`/disputes/${selectedDispute._id}/resolve`, {
        status,
        resolutionNote,
        adjustmentAmount: status === 'resolved_adjusted' ? parseFloat(adjustmentAmount) || 0 : 0,
      });
      if (res.data?.success) {
        toast.success('Dispute updated successfully!');
        setSelectedDispute(null);
        setResolutionNote('');
        setAdjustmentAmount('');
        fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update dispute.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewFlaggedPayment = async (txId, action) => {
    try {
      const res = await API.put(`/disputes/verification/${txId}`, { action });
      if (res.data?.success) {
        toast.success(res.data.message);
        fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed.');
    }
  };

  const openDisputesCount = disputes.filter(d => ['open', 'under_review'].includes(d.status)).length;

  return (
    <div className="space-y-6">
      <Header
        title="Disputes & Payment Verification"
        subtitle="Review customer disputes and inspect suspicious or duplicate payment claims"
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
      />

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('disputes')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'disputes'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>Customer Disputes</span>
          {openDisputesCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black">
              {openDisputesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('verification')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'verification'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Flagged Payments</span>
          {flaggedPayments.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black">
              {flaggedPayments.length}
            </span>
          )}
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
          ))}
        </div>
      ) : activeTab === 'disputes' ? (
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Customer Disputes</h3>
              <p className="text-xs text-slate-500 mt-1">
                When customers report an entry issue from their payment link, it will appear here for review.
              </p>
            </div>
          ) : (
            disputes.map((d) => (
              <div
                key={d._id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1.5 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      {d.customer?.name || d.customerName || 'Customer'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${statusBadges[d.status] || statusBadges.open}`}>
                      {d.status.replace('_', ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      {reasonLabels[d.reason] || d.reason}
                    </span>
                    {d.amount > 0 && (
                      <span className="text-xs font-black text-rose-600">
                        Disputed: ₹{Number(d.amount).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">{d.description}</p>
                  {d.resolutionNote && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      Resolution: {d.resolutionNote} {d.adjustmentAmount > 0 ? `(Adjusted ₹${d.adjustmentAmount})` : ''}
                    </p>
                  )}
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {new Date(d.createdAt).toLocaleString('en-IN')}
                    </span>
                    {d.customer?._id && (
                      <Link
                        to={`/customers/${d.customer._id}`}
                        className="inline-flex items-center gap-1 text-rose-600 font-bold hover:underline"
                      >
                        <span>View Ledger</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {d.evidenceUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewImg(d.evidenceUrl)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Evidence
                    </button>
                  )}
                  {canEditLedger && ['open', 'under_review'].includes(d.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDispute(d);
                        setAdjustmentAmount(d.amount ? String(d.amount) : '');
                        setResolutionNote('');
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition"
                    >
                      Review & Resolve
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {flaggedPayments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Suspicious or Duplicate Claims</h3>
              <p className="text-xs text-slate-500 mt-1">
                All uploaded payment screenshots and UTR references look clean.
              </p>
            </div>
          ) : (
            flaggedPayments.map((tx) => (
              <div
                key={tx._id}
                className="rounded-2xl border border-amber-300/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      {tx.customer?.name || 'Customer'}
                    </span>
                    <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">
                      ₹{Number(tx.amount).toLocaleString('en-IN')}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 text-[10px] font-black uppercase">
                      {tx.verificationStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">{tx.description}</p>
                  {Array.isArray(tx.verificationFlags) && tx.verificationFlags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {tx.verificationFlags.map((flag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold"
                        >
                          {flag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {tx.billImageUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewImg(tx.billImageUrl)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Screenshot
                    </button>
                  )}
                  {canEditLedger && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleReviewFlaggedPayment(tx._id, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewFlaggedPayment(tx._id, 'reject')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject Claim
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Resolve Dispute Modal */}
      <Modal
        isOpen={!!selectedDispute}
        onClose={() => setSelectedDispute(null)}
        title="Resolve Customer Dispute"
      >
        {selectedDispute && (
          <div className="space-y-4 text-left">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1">
              <div className="font-black text-slate-900 dark:text-white">
                {selectedDispute.customer?.name || selectedDispute.customerName} • {reasonLabels[selectedDispute.reason]}
              </div>
              <p className="text-slate-600 dark:text-slate-300">{selectedDispute.description}</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">
                Balance Adjustment Amount (₹) — Optional
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={adjustmentAmount}
                onChange={(e) => setAdjustmentAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold"
              />
              <span className="text-[11px] text-slate-400">
                If you click "Adjust & Resolve", this amount is credited/deducted from customer's balance.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">
                Resolution Note
              </label>
              <textarea
                rows={3}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Explain your verification findings to the customer..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleResolveDispute('resolved_rejected')}
                className="px-4 py-2 rounded-xl border border-rose-300 text-rose-600 font-bold text-xs hover:bg-rose-50 cursor-pointer"
              >
                Reject Dispute
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleResolveDispute('resolved_adjusted')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Adjust Balance & Resolve'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Evidence Preview Modal */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setPreviewImg('')}
        >
          <img src={previewImg} alt="Dispute Evidence" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}

