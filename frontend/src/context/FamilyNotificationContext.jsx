import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import API from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useSocketSync } from '../hooks/useSocketSync';
import { isPrimaryOwner } from '../utils/permissions';
import { toast } from 'react-toastify';

const FamilyNotificationContext = createContext({
  pendingApprovals: [],
  loadingApprovals: false,
  actingId: null,
  refreshApprovals: async () => {},
  approveMember: async () => {},
  rejectMember: async () => {},
});

export const FamilyNotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const isOwner = isPrimaryOwner(user);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [actingId, setActingId] = useState(null);

  const refreshApprovals = useCallback(async () => {
    if (!isOwner) {
      setPendingApprovals([]);
      return;
    }
    setLoadingApprovals(true);
    try {
      const res = await API.get('/family');
      if (res.data?.success) {
        const list = (res.data.data || []).filter(
          (m) => m.inviteStatus === 'pending_owner_approval'
        );
        setPendingApprovals(list);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingApprovals(false);
    }
  }, [isOwner]);

  useEffect(() => {
    refreshApprovals();
  }, [refreshApprovals]);

  useEffect(() => {
    if (!isOwner) return;
    const onFocus = () => refreshApprovals();
    const onApprovalEvent = () => refreshApprovals();
    window.addEventListener('focus', onFocus);
    window.addEventListener('family_approval_requested', onApprovalEvent);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('family_approval_requested', onApprovalEvent);
    };
  }, [isOwner, refreshApprovals]);

  useSocketSync(() => {
    if (isOwner) refreshApprovals();
  }, ['family']);

  const approveMember = async (memberId, memberName) => {
    setActingId(memberId);
    try {
      const res = await API.post(`/family/approve/${memberId}`);
      toast.success(res.data?.message || `${memberName || 'Member'} accepted and joined!`);
      await refreshApprovals();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to accept request.');
    } finally {
      setActingId(null);
    }
  };

  const rejectMember = async (memberId, memberName) => {
    setActingId(memberId);
    try {
      const res = await API.post(`/family/reject/${memberId}`);
      toast.info(res.data?.message || `Rejected join request from ${memberName || 'member'}.`);
      await refreshApprovals();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reject request.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <FamilyNotificationContext.Provider
      value={{
        pendingApprovals,
        loadingApprovals,
        actingId,
        refreshApprovals,
        approveMember,
        rejectMember,
      }}
    >
      {children}
    </FamilyNotificationContext.Provider>
  );
};

export const useFamilyNotifications = () => useContext(FamilyNotificationContext);

