import { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import API from '../api/axios';
import Header from '../components/Layout/Header';
import Modal from '../components/Common/Modal';
import ConfirmDialog from '../components/Common/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useSocketSync } from '../hooks/useSocketSync';
import { useFamilyNotifications } from '../context/FamilyNotificationContext';
import { toast } from 'react-toastify';
import { Users, UserPlus, Shield, Trash2, Check, Mail, Copy, KeyRound, CheckCircle2, XCircle } from 'lucide-react';

const PERMISSION_OPTIONS = [
  { key: 'canViewCustomers', label: 'View Customers & Balances' },
  { key: 'canAddTransaction', label: 'Add Udhaar & Payment Entries' },
  { key: 'canEditLedger', label: 'Edit / Settle Ledger & Resolve Disputes' },
  { key: 'canDeleteTransaction', label: 'Delete Customer / Ledger Records' },
  { key: 'canViewAnalytics', label: 'View Financial Health & Analytics' },
];

export default function FamilyAccessPage() {
  const outletCtx = useOutletContext();
  const [sidebarOpen, setSidebarOpen] = Array.isArray(outletCtx) ? outletCtx : [false, () => {}];
  const { user } = useAuth();
  const { refreshApprovals } = useFamilyNotifications();

  const [owner, setOwner] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastInvite, setLastInvite] = useState(null);
  const [memberToRemove, setMemberToRemove] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    ownerPin: '',
    familyRoleLabel: 'Family Member',
    permissions: {
      canViewCustomers: true,
      canAddTransaction: true,
      canEditLedger: false,
      canDeleteTransaction: false,
      canViewAnalytics: true,
    },
  });

  const canManage = Boolean(user && !user.shopOwner);

  const fetchFamily = useCallback(async () => {
    try {
      const res = await API.get('/family');
      if (res.data?.success) {
        setOwner(res.data.owner);
        setMembers(res.data.data || []);
      }
    } catch {
      toast.error('Failed to load family access records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFamily();
    const onRefresh = () => fetchFamily();
    window.addEventListener('family_approval_requested', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.removeEventListener('family_approval_requested', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [fetchFamily]);

  useSocketSync(fetchFamily, ['family']);

  const handleInvite = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await API.post('/family/invite', form);
      if (res.data?.success) {
        toast.success(res.data.message);
        if (res.data.inviteDetails) {
          setLastInvite(res.data.inviteDetails);
        }
        setShowInviteModal(false);
        setForm({
          name: '',
          email: '',
          phone: '',
          ownerPin: '',
          familyRoleLabel: 'Family Member',
          permissions: {
            canViewCustomers: true,
            canAddTransaction: true,
            canEditLedger: false,
            canDeleteTransaction: false,
            canViewAnalytics: true,
          },
        });
        fetchFamily();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add member.');
    } finally {
      setSubmitting(false);
    }
  };

  const togglePermission = async (member, permKey) => {
    if (!canManage) return;
    const updatedPerms = {
      ...member.permissions,
      [permKey]: !member.permissions?.[permKey],
    };
    try {
      const res = await API.put(`/family/${member._id}`, { permissions: updatedPerms });
      if (res.data?.success) {
        setMembers(prev => prev.map(m => (m._id === member._id ? { ...m, permissions: updatedPerms } : m)));
        toast.success('Permission updated');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update permission.');
    }
  };

  const handleConfirmRemove = async () => {
    if (!memberToRemove) return;
    try {
      if (memberToRemove.inviteStatus === 'pending_owner_approval') {
        await API.post(`/family/reject/${memberToRemove._id}`);
        toast.info(`Join request rejected for ${memberToRemove.name}`);
      } else {
        await API.delete(`/family/${memberToRemove._id}`);
        toast.success(`Access revoked for ${memberToRemove.name}`);
      }
      setMemberToRemove(null);
      fetchFamily();
      refreshApprovals();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  const handleResendInvite = async (memberId) => {
    try {
      const res = await API.post(`/family/resend-invite/${memberId}`);
      toast.success(res.data?.message || 'Verification email resent!');
      if (res.data?.inviteDetails) {
        setLastInvite(res.data.inviteDetails);
      }
      refreshApprovals();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to resend verification email.');
    }
  };

  const handleApproveMember = async (member) => {
    try {
      const res = await API.post(`/family/approve/${member._id}`);
      toast.success(res.data?.message || `${member.name} approved!`);
      fetchFamily();
      refreshApprovals();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to approve member.');
    }
  };

  return (
    <div className="space-y-6">
      <Header
        title="Family Khata Access"
        subtitle="Allow authorized family members or shop staff to view or manage selected khata records"
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="text-left">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Primary Shop Owner</div>
          <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
            {owner?.name || user?.name} • {owner?.storeName || user?.storeName}
          </div>
          <div className="text-xs text-slate-500">{owner?.email || user?.email}</div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm cursor-pointer transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Family / Staff Member</span>
          </button>
        )}
      </div>

      {/* Owner-only Acceptance Code Card (never sent in the email for two-factor security) */}
      {canManage && lastInvite && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs space-y-1.5">
            <div className="font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" />
              <span>Owner Acceptance Code for {lastInvite.name} ({lastInvite.email})</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-sans font-extrabold text-base tracking-[0.25em] text-rose-600">
                {lastInvite.ownerCode}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                Verification link emailed. Share this code privately with {lastInvite.name} so they can activate their account and set their own password.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(lastInvite.ownerCode);
              toast.success('Acceptance code copied!');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Code
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2].map(i => (
            <div key={i} className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
          ))}
        </div>
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <Users className="w-10 h-10 text-rose-500 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Family or Staff Accounts Yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Add trusted family members or employees with custom permissions so they can record daily udhaar without having full delete/admin control.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {members.map((m) => (
            <div
              key={m._id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-left shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-slate-900 dark:text-white">{m.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                      {m.familyRoleLabel || 'Family Member'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      m.inviteStatus === 'pending_verification'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        : m.inviteStatus === 'pending_owner_approval'
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    }`}>
                      {m.inviteStatus === 'pending_verification'
                        ? 'Pending Verification'
                        : m.inviteStatus === 'pending_owner_approval'
                          ? 'Awaiting Your Approval'
                          : 'Verified & Active'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{m.email} {m.phone ? `• ${m.phone}` : ''}</div>
                  {canManage && m.inviteStatus === 'pending_verification' && (
                    <button
                      type="button"
                      onClick={() => handleResendInvite(m._id)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      <Mail className="w-3 h-3" /> Resend Email Link & New Code
                    </button>
                  )}
                  {canManage && m.inviteStatus === 'pending_owner_approval' && (
                    <div className="mt-3 p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                        Email &amp; code verified — approve to let {m.name} join
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproveMember(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer border-0 transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Join
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemberToRemove(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer transition"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => setMemberToRemove(m)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition"
                    title="Revoke Access"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-rose-500" /> Permissions
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_OPTIONS.map((opt) => {
                    const enabled = !!m.permissions?.[opt.key];
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={!canManage}
                        onClick={() => togglePermission(m, opt.key)}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border text-[11px] font-bold transition text-left ${
                          enabled
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                            : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400'
                        } ${canManage ? 'cursor-pointer hover:opacity-90' : 'opacity-70 cursor-not-allowed'}`}
                      >
                        <span className="truncate pr-2">{opt.label}</span>
                        {enabled && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Invite Modal */}
      <Modal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title="Add Family Member or Employee"
      >
        <form onSubmit={handleInvite} className="space-y-4 text-left">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Suresh Sharma"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Role Label</label>
              <select
                value={form.familyRoleLabel}
                onChange={(e) => setForm({ ...form, familyRoleLabel: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold"
              >
                <option value="Family Member">Family Member</option>
                <option value="Co-Owner">Co-Owner</option>
                <option value="Cashier">Cashier / Counter Staff</option>
                <option value="Accountant">Accountant</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Member Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="member@example.com"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Phone (Optional)</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Assign Permissions</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PERMISSION_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={!!form.permissions[opt.key]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        permissions: { ...form.permissions, [opt.key]: e.target.checked },
                      })
                    }
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {user?.hasPin && (
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Confirm Your 4-Digit Owner Security PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={form.ownerPin}
                onChange={(e) => setForm({ ...form, ownerPin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                placeholder="Enter your 4-digit PIN to authorize"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold tracking-[0.25em]"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowInviteModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              {submitting ? 'Sending Invite...' : 'Send Verification Email'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!memberToRemove}
        onClose={() => setMemberToRemove(null)}
        onConfirm={handleConfirmRemove}
        title={
          memberToRemove?.inviteStatus === 'pending_owner_approval'
            ? 'Reject Family Join Request'
            : 'Revoke Family Khata Access'
        }
        message={
          memberToRemove
            ? memberToRemove.inviteStatus === 'pending_owner_approval'
              ? `Reject the join request from ${memberToRemove.name} (${memberToRemove.email})? They will be notified and will not be able to sign in.`
              : `Are you sure you want to revoke Family Khata access for ${memberToRemove.name}? They will no longer be able to view or manage your shop records.`
            : ''
        }
        confirmText={
          memberToRemove?.inviteStatus === 'pending_owner_approval'
            ? 'Reject Request'
            : 'Revoke Access'
        }
        danger
      />
    </div>
  );
}
