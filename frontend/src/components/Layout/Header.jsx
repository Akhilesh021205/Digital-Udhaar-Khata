import { useState, useRef, useEffect, useContext } from 'react';
import { useNavigate, useOutletContext, NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useFamilyNotifications } from '../../context/FamilyNotificationContext';
import { isPrimaryOwner } from '../../utils/permissions';
import {
  HiOutlineMenuAlt2,
  HiOutlineUser,
  HiOutlineLogout,
  HiOutlineSun,
  HiOutlineMoon,
  HiOutlineHome,
  HiOutlineUsers,
  HiOutlineCog,
  HiOutlineBell,
  HiOutlineBookOpen,
  HiOutlineClock,
  HiEye,
  HiEyeOff,
  HiOutlineFingerPrint,
  HiOutlineX,
  HiOutlineLockClosed,
  HiOutlineShieldCheck,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlineUserGroup
} from 'react-icons/hi';
import { FaQrcode } from 'react-icons/fa';
import Logo from '../Common/Logo';
import { SidebarContext } from './Layout';
import API from '../../api/axios';
import { toast } from 'react-toastify';

const base64urlToUint8Array = (base64url) => {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const Header = ({ title, subtitle, onToggleSidebar }) => {
  const { user, logout, updateUser } = useAuth();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { pendingApprovals, actingId, approveMember, rejectMember, refreshApprovals } = useFamilyNotifications();
  const isOwner = isPrimaryOwner(user);
  const navigate = useNavigate();
  const sidebarCtx = useContext(SidebarContext);
  const context = sidebarCtx || useOutletContext();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const dropdownRef = useRef(null);
  const notifRef = useRef(null);



  const toggleSidebar = () => {
    if (context && Array.isArray(context)) {
      const [sidebarOpen, setSidebarOpen] = context;
      setSidebarOpen(!sidebarOpen);
    } else if (onToggleSidebar) {
      onToggleSidebar();
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <>
      <header className="fixed top-0 right-0 left-0 md:left-64 h-18 flex items-center justify-between px-4 sm:px-6 lg:px-8 bg-light-cream/70 dark:bg-slate-900/80 backdrop-blur-md border-b border-soft-gray dark:border-slate-800 shadow-xs z-30 transition-all duration-300">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-base lg:text-lg font-bold text-deep-navy dark:text-white leading-tight tracking-tight font-outfit">{title}</h1>
            {subtitle && (
              <p className="hidden sm:block text-[10px] lg:text-xs text-slate-gray dark:text-slate-400 mt-0.5 leading-none font-medium">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0" id="header-actions">
          {/* Ask AI (KhataGPT) Header Button */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-khatagpt'))}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-rose-600 hover:to-red-600 text-white text-xs font-bold rounded-full shadow-sm hover:shadow transition-all cursor-pointer border-none"
            title="Ask AI (KhataGPT)"
            id="ai-chat-btn"
          >
            <span>Ask AI</span>
          </button>

          {/* Voice Entry Mic Header Button */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('toggle-dashboard-mic'))}
            className="w-9 h-9 bg-pure-white dark:bg-slate-800 border border-soft-gray dark:border-slate-700 hover:bg-light-cream/50 dark:hover:bg-slate-700/60 rounded-full cursor-pointer text-orange hover:text-orange-hover transition-all flex items-center justify-center shadow-xs outline-none"
            title="Voice Entry"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          </button>

          {/* Primary Shop Owner Notifications Bell */}
          {isOwner && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) refreshApprovals();
                }}
                className="relative w-9 h-9 bg-pure-white dark:bg-slate-800 border border-soft-gray dark:border-slate-700 hover:bg-light-cream/50 dark:hover:bg-slate-700/60 rounded-full cursor-pointer text-slate-gray dark:text-slate-300 hover:text-deep-navy dark:hover:text-white transition-all flex items-center justify-center shadow-xs outline-none"
                title="Notifications & Approval Requests"
              >
                <HiOutlineBell size={18} className={pendingApprovals.length > 0 ? 'text-rose-600' : ''} />
                {pendingApprovals.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-sm animate-pulse">
                    {pendingApprovals.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute top-full mt-2 right-0 w-80 sm:w-96 p-3 bg-pure-white dark:bg-slate-900 border border-soft-gray dark:border-slate-800 rounded-2xl shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-soft-gray/60 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-deep-navy dark:text-white">
                        Notifications
                      </span>
                      {pendingApprovals.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 text-[10px] font-black">
                          {pendingApprovals.length} Pending
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/family');
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline bg-transparent border-0 cursor-pointer p-0"
                    >
                      Family Access
                    </button>
                  </div>

                  {pendingApprovals.length === 0 ? (
                    <div className="py-6 text-center space-y-1.5">
                      <HiOutlineBell size={22} className="mx-auto text-slate-400" />
                      <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        No pending approval requests
                      </div>
                      <p className="text-[11px] text-slate-400 m-0">
                        When a family or staff member verifies their invite code, you can accept or reject them here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                      {pendingApprovals.map((reqMember) => (
                        <div
                          key={reqMember._id}
                          className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/20 space-y-2.5 text-left"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                              <HiOutlineUserGroup size={16} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-black text-deep-navy dark:text-white truncate">
                                {reqMember.name} • {reqMember.familyRoleLabel || 'Family Member'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {reqMember.email}
                              </div>
                              <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                                Email &amp; acceptance code verified — awaiting your approval
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={actingId === reqMember._id}
                              onClick={() => approveMember(reqMember._id, reqMember.name)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold border-0 cursor-pointer transition disabled:opacity-50"
                            >
                              <HiOutlineCheckCircle size={14} />
                              <span>{actingId === reqMember._id ? 'Saving...' : 'Accept'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={actingId === reqMember._id}
                              onClick={() => rejectMember(reqMember._id, reqMember.name)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer transition disabled:opacity-50"
                            >
                              <HiOutlineXCircle size={14} />
                              <span>Reject</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Theme toggle button */}
          <button
            onClick={toggleTheme}
            className="w-9 h-9 bg-pure-white dark:bg-slate-800 border border-soft-gray dark:border-slate-700 hover:bg-light-cream/50 dark:hover:bg-slate-700/60 rounded-full cursor-pointer text-slate-gray dark:text-slate-300 hover:text-deep-navy dark:hover:text-white transition-all flex items-center justify-center shadow-xs outline-none"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? (
              <HiOutlineSun className="text-amber-400 animate-pulse" size={18} />
            ) : (
              <HiOutlineMoon className="text-indigo-600" size={18} />
            )}
          </button>

          <div className="relative" ref={dropdownRef}>
            <button
              className="flex items-center gap-2.5 p-1 pr-3 bg-pure-white dark:bg-slate-800 border border-soft-gray dark:border-slate-700 rounded-full cursor-pointer hover:bg-light-cream/30 hover:border-orange/30 transition-all text-deep-navy dark:text-white outline-none"
              onClick={() => setDropdownOpen(!dropdownOpen)}
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange to-orange-hover flex items-center justify-center font-bold text-xs text-white overflow-hidden shrink-0 shadow-inner">
                {user?.avatar ? (
                  <img src={user.avatar} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  user?.name?.charAt(0)?.toUpperCase() || 'U'
                )}
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-xs font-semibold leading-tight">{user?.name || 'User'}</div>
                <div className="text-[10px] text-slate-gray leading-none mt-0.5">{user?.storeName || 'Store'}</div>
              </div>
            </button>

            {dropdownOpen && (
              <div className="absolute top-full mt-2 right-0 min-w-48 p-1.5 bg-pure-white dark:bg-slate-900 border border-soft-gray dark:border-slate-800 rounded-xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                <button
                  onClick={() => { setDropdownOpen(false); navigate('/settings'); }}
                  className="flex items-center gap-2.5 w-full px-3 py-2 bg-transparent border-0 text-slate-gray dark:text-slate-300 cursor-pointer rounded-lg text-sm transition-colors hover:bg-slate-gray/5 dark:hover:bg-slate-800 hover:text-deep-navy dark:hover:text-white text-left font-medium"
                >
                  <HiOutlineUser className="shrink-0 text-slate-gray" size={16} /> Profile & Settings
                </button>
                <div className="h-px bg-soft-gray dark:bg-slate-800 my-1.5 mx-2" />
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2.5 w-full px-3 py-2 bg-transparent border-0 text-red-give cursor-pointer rounded-lg text-sm transition-colors hover:bg-red-give/10 text-left font-medium"
                >
                  <HiOutlineLogout className="shrink-0 text-red-give" size={16} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
};

export default Header;
