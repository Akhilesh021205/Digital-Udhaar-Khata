import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  HiOutlineHome,
  HiOutlineUsers,
  HiOutlineBookOpen,
  HiOutlineClock,
  HiOutlineCog,
  HiOutlineUserGroup,
  HiOutlineDotsHorizontal,
  HiOutlineShieldCheck,
  HiOutlineX,
} from 'react-icons/hi';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../hooks/useAuth';
import { hasPermission } from '../../utils/permissions';

const MobileBottomNav = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const canViewCustomers = hasPermission(user, 'canViewCustomers');
  const showFamilyTab = user?.role !== 'family_member';

  const primaryTabs = [
    { to: '/dashboard', icon: HiOutlineHome, label: t('dashboard') || 'Home', end: true },
    ...(canViewCustomers
      ? [
          { to: '/customers', icon: HiOutlineUsers, label: t('customers') || 'Customers' },
          { to: '/cashbook', icon: HiOutlineBookOpen, label: t('cashbook') || 'Cashbook' },
        ]
      : []),
  ];

  const moreItems = [
    ...(canViewCustomers
      ? [
          { to: '/history', icon: HiOutlineClock, label: 'Transaction History' },
          { to: '/disputes', icon: HiOutlineShieldCheck, label: 'Disputes & Checks' },
        ]
      : []),
    ...(showFamilyTab ? [{ to: '/family', icon: HiOutlineUserGroup, label: 'Family Access' }] : []),
    { to: '/settings', icon: HiOutlineCog, label: t('settings') || 'Settings' },
  ];

  const isMoreActive = moreItems.some((item) => location.pathname.startsWith(item.to));

  const prefetchRoute = (to) => {
    if (to === '/dashboard') import('../../pages/DashboardPage');
    else if (to === '/customers') import('../../pages/CustomersPage');
    else if (to === '/cashbook') import('../../pages/CashbookPage');
    else if (to === '/history') import('../../pages/PermanentHistoryPage');
    else if (to === '/family') import('../../pages/FamilyAccessPage');
    else if (to === '/settings') import('../../pages/SettingsPage');
  };

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden bg-black/30 backdrop-blur-[1px]"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="absolute bottom-16 left-0 right-0 bg-pure-white border-t border-soft-gray rounded-t-2xl shadow-2xl p-4 space-y-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 mb-1 border-b border-soft-gray">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">More Features</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
              >
                <HiOutlineX size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {moreItems.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  onMouseEnter={() => prefetchRoute(to)}
                  onTouchStart={() => prefetchRoute(to)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-red-50 text-[#E22D34]'
                        : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                    }`
                  }
                >
                  <Icon size={18} />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-30 md:hidden bg-pure-white border-t border-soft-gray shadow-[0_-2px_12px_rgba(15,23,42,0.08)] safe-area-bottom">
        <div className="flex items-stretch min-h-16">
          {primaryTabs.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMoreOpen(false)}
              onMouseEnter={() => prefetchRoute(to)}
              onTouchStart={() => prefetchRoute(to)}
              className={({ isActive }) =>
                `flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 select-none ${
                  isActive ? 'text-[#E22D34]' : 'text-gray-400'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`flex items-center justify-center w-7 h-7 rounded-lg transition-all duration-150 ${isActive ? 'bg-red-50 scale-110' : ''}`}>
                    <Icon size={20} />
                  </span>
                  <span className={`truncate max-w-[72px] text-center whitespace-nowrap ${isActive ? 'text-[#E22D34]' : 'text-gray-400'}`}>{label}</span>
                </>
              )}
            </NavLink>
          ))}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 select-none ${
              moreOpen || isMoreActive ? 'text-[#E22D34]' : 'text-gray-400'
            }`}
          >
            <span className={`flex items-center justify-center w-7 h-7 rounded-lg transition-all duration-150 ${moreOpen || isMoreActive ? 'bg-red-50 scale-110' : ''}`}>
              <HiOutlineDotsHorizontal size={20} />
            </span>
            <span className={`truncate max-w-[72px] text-center whitespace-nowrap ${moreOpen || isMoreActive ? 'text-[#E22D34]' : 'text-gray-400'}`}>
              More
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};

export default MobileBottomNav;
