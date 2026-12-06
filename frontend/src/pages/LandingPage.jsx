import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  BookOpen,
  Sun,
  Moon,
  ArrowRight,
  ShieldCheck,
  Bell,
  Lock,
  Mic,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Check,
  CheckCircle2,
  CheckCheck,
  RefreshCw,
  Loader2,
  Star,
  Zap,
  Smartphone,
  ChevronRight,
  Send,
  QrCode,
  DollarSign
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { pingBackendWarmup } from '../api/axios';

const voiceCommands = [
  {
    command: 'Ramesh ke ₹500 udhaar likh do',
    result: 'Added ₹500 to Ramesh Kumar (New Balance: ₹1,950)',
    type: 'debit',
    tag: 'Kirana items'
  },
  {
    command: 'Suresh Traders se ₹2,000 jama karo',
    result: 'Recorded ₹2,000 payment from Suresh Traders',
    type: 'credit',
    tag: 'UPI GPay'
  },
  {
    command: 'Anil Store ka balance kitna hai?',
    result: 'Anil Store owes ₹5,600 (due 3 days ago)',
    type: 'query',
    tag: 'Due alert'
  },
  {
    command: 'Sabhi overdue walo ko reminder bhejo',
    result: '4 WhatsApp payment reminders queued & ready',
    type: 'action',
    tag: 'Bulk WhatsApp'
  }
];

const LandingPage = () => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('ledger'); // 'ledger' | 'voice' | 'whatsapp'
  const [voiceIndex, setVoiceIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [whatsappPaid, setWhatsappPaid] = useState(false);

  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  // Non-blocking background warmup ping for free-tier servers
  useEffect(() => {
    pingBackendWarmup();
  }, []);

  // Preload route chunks on user intent (hover or focus)
  const preloadRoute = (route) => {
    try {
      if (route === 'login') import('./LoginPage');
      if (route === 'register') import('./RegisterPage');
      if (route === 'dashboard') import('./DashboardPage');
      if (route === 'customers') import('./CustomersPage');
    } catch {
      // Safe fallback
    }
  };

  const handleGetStarted = (e) => {
    e.preventDefault();
    const cleanNumber = phoneNumber.replace(/\D/g, '');

    if (!cleanNumber) {
      toast.error('Please enter your 10-digit mobile number');
      return;
    }

    if (cleanNumber.length !== 10) {
      toast.error('Mobile number must be exactly 10 digits');
      return;
    }

    setSubmitting(true);
    setTimeout(() => {
      navigate(`/register?phone=${encodeURIComponent(cleanNumber)}`);
    }, 150);
  };

  const handleNextVoiceCommand = () => {
    setIsListening(true);
    setTimeout(() => {
      setVoiceIndex((prev) => (prev + 1) % voiceCommands.length);
      setIsListening(false);
    }, 300);
  };

  const activeCommand = voiceCommands[voiceIndex];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FAF8F5] text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      
      {/* 1. STICKY GLASS NAVBAR */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-[#FAF8F5]/85 backdrop-blur-md transition-colors duration-200 dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          
          {/* Brand Logo & Tagline */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-left border-0 bg-transparent p-0 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-[#991B1B] via-[#B91C1C] to-red-500 text-white shadow-md shadow-red-600/20">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-base sm:text-lg font-black tracking-tight text-slate-950 dark:text-white leading-tight">
                AI Digital Khata
              </span>
              <span className="hidden xs:block text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Smarter Credit. Simpler Business.
              </span>
            </div>
          </button>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              type="button"
              aria-label="Toggle dark mode"
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/80 bg-white text-slate-700 shadow-sm transition duration-150 active:scale-[0.98] hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                onMouseEnter={() => preloadRoute('dashboard')}
                onFocus={() => preloadRoute('dashboard')}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#B91C1C] to-[#991B1B] px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-md shadow-red-600/25 transition duration-150 active:scale-[0.98] hover:from-[#991B1B] hover:to-[#7F1D1D] cursor-pointer"
              >
                <span>Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex items-center gap-2 sm:gap-2.5">
                {/* Log In Link (hidden on extra-small mobile viewports) */}
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  onMouseEnter={() => preloadRoute('login')}
                  onFocus={() => preloadRoute('login')}
                  className="hidden sm:inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition duration-150 active:scale-[0.98] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Log In
                </button>

                {/* Start Free Button */}
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  onMouseEnter={() => preloadRoute('register')}
                  onFocus={() => preloadRoute('register')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] px-3.5 py-2 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold text-white shadow-md shadow-red-600/25 transition duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <span>Start Free</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. SPLIT HERO SECTION */}
      <section className="relative overflow-x-hidden pt-6 pb-12 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
            
            {/* Left Column: Headline & Action */}
            <div className="text-left lg:col-span-6 xl:col-span-6">
              
              {/* Red Pill Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 px-3.5 py-1 text-xs font-bold text-red-700 dark:text-red-300 mb-4 shadow-sm">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                </span>
                <span>AI Digital Khata</span>
              </div>

              {/* Bold Headline */}
              <h1 className="text-4xl sm:text-5xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.12]">
                Udhaar ka hisaab,{' '}
                <span className="block text-[#B91C1C] dark:text-red-500">ab bilkul easy.</span>
              </h1>

              {/* Subtitles */}
              <p className="mt-4 text-base sm:text-lg font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                Track customer credit, collect 3x faster via WhatsApp reminders, and settle payments effortlessly.
              </p>
              <p className="mt-2 text-xs sm:text-sm font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                Built for Kirana shops, supermarkets, wholesale dealers, and service providers. No bulky paper registers or forgotten debts.
              </p>

              {/* Input & Call-to-Action Form */}
              {user ? (
                <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    onMouseEnter={() => preloadRoute('dashboard')}
                    onFocus={() => preloadRoute('dashboard')}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/25 transition duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <span>Open My Khata Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/customers')}
                    onMouseEnter={() => preloadRoute('customers')}
                    onFocus={() => preloadRoute('customers')}
                    className="min-h-[46px] inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition duration-150 active:scale-[0.98] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Customers
                  </button>
                </div>
              ) : (
                <form onSubmit={handleGetStarted} className="mt-7 flex flex-col sm:flex-row items-stretch gap-2.5 max-w-lg">
                  <div className="flex items-center flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-sm focus-within:border-[#B91C1C] focus-within:ring-2 focus-within:ring-[#B91C1C]/15 transition duration-150">
                    <span className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 mr-2 border-r border-slate-200 dark:border-slate-700 pr-2 select-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      maxLength={10}
                      inputMode="numeric"
                      placeholder="Enter 10-digit mobile number"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="w-full bg-transparent text-xs sm:text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    onMouseEnter={() => preloadRoute('register')}
                    onFocus={() => preloadRoute('register')}
                    className="min-h-[46px] whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-md shadow-red-600/25 transition duration-150 active:scale-[0.98] disabled:opacity-75 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <span>Get Started</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* 3 Trust Badges */}
              <div className="mt-6 flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> 100% Safe & Backed Up
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-red-700 dark:text-red-300">
                  <Bell className="h-3.5 w-3.5" /> WhatsApp Reminders
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-blue-700 dark:text-blue-300">
                  <Lock className="h-3.5 w-3.5" /> Biometric Protected
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Business Dashboard Preview Card */}
            <div className="relative lg:col-span-6 xl:col-span-6">
              
              {/* Outer Card Container */}
              <div className="relative rounded-2xl border border-slate-200/80 bg-white/95 p-4 sm:p-5 shadow-xl transition-colors duration-200 dark:border-slate-800 dark:bg-slate-900/95 text-left">
                
                {/* Header Row: Store Profile + Interactive Tabs */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5 mb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-red-600 to-rose-700 text-xs font-black text-white shadow-sm">
                      SK
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                        Sharma Kirana Store
                      </div>
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Online • Instant Cloud Sync</span>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Switcher Tabs */}
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ledger')}
                      className={`px-2.5 py-1 rounded-lg transition duration-150 cursor-pointer ${
                        activeTab === 'ledger'
                          ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Ledger
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('voice')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition duration-150 cursor-pointer ${
                        activeTab === 'voice'
                          ? 'bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Mic className="h-3 w-3" />
                      <span>AI Voice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('whatsapp')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition duration-150 cursor-pointer ${
                        activeTab === 'whatsapp'
                          ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <MessageSquare className="h-3 w-3" />
                      <span>WhatsApp</span>
                    </button>
                  </div>
                </div>

                {/* TAB 1: LEDGER VIEW */}
                {activeTab === 'ledger' && (
                  <div className="space-y-3.5">
                    {/* Metric Cards */}
                    <div className="grid grid-cols-3 gap-2 sm:gap-2.5 text-left">
                      <div className="rounded-xl border border-red-200/80 bg-red-50/70 p-2 sm:p-2.5 dark:border-red-900/40 dark:bg-red-950/30">
                        <span className="block text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400 truncate">
                          YOU WILL GET
                        </span>
                        <span className="mt-0.5 block text-xs sm:text-sm font-black text-slate-950 dark:text-white">
                          ₹2,45,000
                        </span>
                      </div>

                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-2 sm:p-2.5 dark:border-emerald-900/40 dark:bg-emerald-950/30">
                        <span className="block text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                          YOU WILL GIVE
                        </span>
                        <span className="mt-0.5 block text-xs sm:text-sm font-black text-slate-950 dark:text-white">
                          ₹76,500
                        </span>
                      </div>

                      <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-2 sm:p-2.5 dark:border-blue-900/40 dark:bg-blue-950/30">
                        <span className="block text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 truncate">
                          NET BALANCE
                        </span>
                        <span className="mt-0.5 block text-xs sm:text-sm font-black text-slate-950 dark:text-white">
                          ₹1,68,500
                        </span>
                      </div>
                    </div>

                    {/* Mini Cashflow Activity Visualizer */}
                    <div className="flex h-12 items-end gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <span className="text-[10px] font-bold text-slate-400 select-none mr-1">Activity:</span>
                      {[38, 70, 42, 88, 55, 96, 62, 85, 48, 76].map((h, i) => (
                        <span
                          key={i}
                          className={`flex-1 rounded-t-sm transition-all duration-300 ${
                            i === 3 || i === 5 ? 'bg-emerald-500' : i === 2 ? 'bg-blue-500' : 'bg-red-500'
                          }`}
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>

                    {/* Customer Rows List */}
                    <div className="space-y-2">
                      {/* Customer 1: Ramesh Kumar */}
                      <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-left transition duration-150 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-red-100 text-xs font-black text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            R
                          </span>
                          <div>
                            <div className="text-xs font-black text-slate-900 dark:text-white">
                              Ramesh Kumar
                            </div>
                            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              Kirana items • Due today
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-black text-red-600 dark:text-red-400">
                            ₹12,500
                          </div>
                          <span className="inline-block rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                            Due today
                          </span>
                        </div>
                      </div>

                      {/* Customer 2: Suresh Traders */}
                      <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-left transition duration-150 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-100 text-xs font-black text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            S
                          </span>
                          <div>
                            <div className="text-xs font-black text-slate-900 dark:text-white">
                              Suresh Traders
                            </div>
                            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              Wholesale grain • Settled
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                            +₹8,000
                          </div>
                          <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Paid via UPI
                          </span>
                        </div>
                      </div>

                      {/* Customer 3: Anil Store */}
                      <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-left transition duration-150 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-amber-100 text-xs font-black text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            A
                          </span>
                          <div>
                            <div className="text-xs font-black text-slate-900 dark:text-white">
                              Anil Store
                            </div>
                            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              Monthly invoice • Due 3d ago
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-black text-red-600 dark:text-red-400">
                            ₹5,600
                          </div>
                          <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                            Reminder sent
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: AI VOICE VIEW */}
                {activeTab === 'voice' && (
                  <div className="space-y-3 p-1 text-left">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        <span>Hinglish Speech Recognition</span>
                      </div>
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                        Simulate Mode
                      </span>
                    </div>

                    {/* Voice Input Equalizer Card */}
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-600 text-white shadow-md shadow-red-600/30">
                          <Mic className={`h-5 w-5 ${isListening ? 'animate-bounce' : ''}`} />
                        </div>
                        <div className="flex-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Voice Command
                          </span>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            "{activeCommand.command}"
                          </p>
                        </div>
                      </div>

                      {/* Equalizer animation bars */}
                      <div className="mt-3 flex items-center justify-center gap-1">
                        {[40, 75, 55, 90, 60, 85, 45, 95, 70, 50, 80, 40].map((h, idx) => (
                          <span
                            key={idx}
                            className="w-1 rounded-full bg-red-500 transition-all duration-200"
                            style={{ height: isListening ? `${(h * 1.2) % 24 + 6}px` : `${h / 4 + 4}px` }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* AI Output Result Box */}
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 p-3 text-left dark:border-emerald-900/40 dark:bg-emerald-950/30">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{activeCommand.result}</span>
                      </div>
                    </div>

                    {/* Interactive Command Cycler Button */}
                    <button
                      type="button"
                      onClick={handleNextVoiceCommand}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 py-2.5 text-xs font-bold transition duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isListening ? 'animate-spin' : ''}`} />
                      <span>Try Next Hinglish Voice Command</span>
                    </button>
                  </div>
                )}

                {/* TAB 3: WHATSAPP REMINDER VIEW */}
                {activeTab === 'whatsapp' && (
                  <div className="space-y-3 p-1 text-left">
                    {/* WhatsApp Chat Simulation */}
                    <div className="rounded-xl border border-emerald-200/70 bg-[#EFEAE2] p-3 text-left dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-center justify-between border-b border-black/5 dark:border-white/5 pb-2 mb-2">
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          <span>Ramesh Kumar (Customer)</span>
                        </span>
                        <span className="text-[9px] font-semibold text-slate-500">10:14 AM</span>
                      </div>

                      {/* WhatsApp Speech Bubble */}
                      <div className="max-w-[90%] rounded-2xl rounded-tl-xs bg-white p-3 text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100">
                        <p className="text-xs font-semibold leading-relaxed">
                          Namaste Ramesh ji, Sharma Kirana Store se aapka <strong className="text-red-600 dark:text-red-400">₹1,450</strong> ka udhaar hisaab pending hai.
                        </p>
                        
                        {/* Interactive UPI Payment Card inside WhatsApp */}
                        <div className="mt-2.5 rounded-xl border border-emerald-500/30 bg-emerald-50/90 p-2.5 dark:bg-emerald-950/40">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-emerald-800 dark:text-emerald-300">
                              Instant UPI Payment
                            </span>
                            <span className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                              ₹1,450
                            </span>
                          </div>
                          <div className="mt-1 text-[9px] text-slate-600 dark:text-slate-400">
                            Pay securely via PhonePe, Google Pay, or Paytm
                          </div>
                          <button
                            type="button"
                            onClick={() => setWhatsappPaid((prev) => !prev)}
                            className="w-full mt-2 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 py-1.5 text-[11px] font-bold text-white shadow-xs transition duration-150 active:scale-[0.98] cursor-pointer"
                          >
                            {whatsappPaid ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-white shrink-0" />
                                <span>Paid ₹1,450 via PhonePe</span>
                              </>
                            ) : (
                              <>
                                <Zap className="h-3 w-3" />
                                <span>1-Tap UPI Pay Link</span>
                              </>
                            )}
                          </button>
                        </div>
                        {whatsappPaid && (
                          <div className="mt-2 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 p-2 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>Instant Settlement Received • Bank Account Credited</span>
                          </div>
                        )}
                        <div className="mt-1.5 flex items-center justify-end gap-1 text-[9px] font-medium text-slate-400">
                          <span>10:14 AM</span>
                          <span>•</span>
                          <span>Delivered</span>
                          <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 dark:text-emerald-300 px-1">
                      <span className="flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" /> 3x faster collection without awkward calls
                      </span>
                      <span>Zero fee</span>
                    </div>
                  </div>
                )}

              </div>

              {/* Floating Glassmorphic AI Voice Pill:
                  Desktop: lg:absolute lg:-bottom-5 lg:-left-6
                  Mobile: mt-3 lg:mt-0 */}
              <div className="mt-3 lg:mt-0 lg:absolute lg:-bottom-5 lg:-left-6 z-20">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('voice');
                    handleNextVoiceCommand();
                  }}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 text-left transition duration-150 active:scale-[0.98] cursor-pointer hover:border-red-300 dark:hover:border-red-900/60"
                >
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-red-600 text-white shadow-sm shadow-red-600/30">
                    <Mic className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      "Ramesh ke ₹500 udhaar likh do"
                    </span>
                    <span className="flex items-center gap-1 text-xs font-black text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Added ₹500 to Ramesh Kumar</span>
                    </span>
                  </div>
                </button>
              </div>

            </div>

          </div>
        </div>
      </section>

      {/* 3. POWERFUL FEATURES: 3-CARD BENTO GRID */}
      <section className="relative w-full py-12 sm:py-16" id="features">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 text-center">
          
          <div className="mx-auto max-w-2xl text-center mb-10 sm:mb-12">
            <span className="inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-black uppercase tracking-wider text-[#B91C1C] dark:bg-red-950/40 dark:text-red-300 mb-2.5">
              POWERFUL FEATURES
            </span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-950 dark:text-white tracking-tight">
              Everything your counter needs to run smoothly every day.
            </h2>
            <p className="mt-3 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 leading-relaxed">
              Fast entries, clear balances, timely reminders, and automatic cloud backups make daily business stress-free.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            
            {/* Bento Card 1: Hinglish Voice & Bill OCR */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-red-100 text-[#B91C1C] dark:bg-red-950/50 dark:text-red-400 mb-4">
                <Mic className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-black text-slate-950 dark:text-white">
                Hinglish Voice & Bill OCR
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                Speak directly in natural Hinglish or capture a quick photo of handwritten slips. The AI engine instantly parses names, items, and credit amounts without manual typing.
              </p>
            </div>

            {/* Bento Card 2: 1-Tap WhatsApp & UPI */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 mb-4">
                <MessageSquare className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-black text-slate-950 dark:text-white">
                1-Tap WhatsApp & UPI
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                Send polite, automated reminders via WhatsApp with direct dynamic UPI payment links. Customers settle dues in one tap through Google Pay, PhonePe, or Paytm.
              </p>
            </div>

            {/* Bento Card 3: Smart Overdue Insights */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 mb-4">
                <TrendingUp className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-black text-slate-950 dark:text-white">
                Smart Overdue Insights
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                AI analytics flag delayed accounts before they become bad debts, forecast weekly cash inflows, and prioritize collection schedules to keep your cash flow healthy.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* 4. THREE-STEP WORKFLOW STRIP */}
      <section className="relative w-full py-12 sm:py-16" id="how-it-works">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          
          <div className="mx-auto max-w-2xl text-center mb-10 sm:mb-12">
            <span className="inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-black uppercase tracking-wider text-[#B91C1C] dark:bg-red-950/40 dark:text-red-300 mb-2.5">
              SIMPLE 3-STEP FLOW
            </span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-950 dark:text-white tracking-tight">
              From customer credit entry to full collection in minutes.
            </h2>
            <p className="mt-3 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 leading-relaxed">
              Designed for speed behind busy store counters. Tap, record, and let AI handle the reminders.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6">
            
            {/* Step 1 */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <span className="mb-3.5 grid h-9 w-9 place-items-center rounded-xl bg-[#B91C1C] text-xs font-black text-white shadow-md shadow-red-600/30">
                01
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-white">
                01 Enter Mobile Number
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                Quick 30-second store registration with instant OTP verification. No complicated paperwork, credit cards, or lengthy setups.
              </p>
            </div>

            {/* Step 2 */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <span className="mb-3.5 grid h-9 w-9 place-items-center rounded-xl bg-[#B91C1C] text-xs font-black text-white shadow-md shadow-red-600/30">
                02
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-white">
                02 Speak or Log Udhaar
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                Type the amount or use Hinglish voice speech. The digital khata automatically calculates pending balances and updates ledger accounts.
              </p>
            </div>

            {/* Step 3 */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <span className="mb-3.5 grid h-9 w-9 place-items-center rounded-xl bg-[#B91C1C] text-xs font-black text-white shadow-md shadow-red-600/30">
                03
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-white">
                03 Collect Faster via UPI
              </h3>
              <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                Customers receive an automated WhatsApp notification with a one-tap UPI pay link to transfer dues straight into your bank account.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* 5. RESTYLED CUSTOM SECTIONS: CUSTOMER REVIEWS / TESTIMONIALS */}
      {/* Kept below the 3-step workflow strip and restyled using bg-[#FAF8F5] / dark:bg-slate-950 and rounded-2xl border border-slate-200/80 dark:border-slate-800 */}
      <section className="relative w-full py-12 sm:py-16" id="reviews">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          
          <div className="mx-auto max-w-2xl text-center mb-10 sm:mb-12">
            <span className="inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-black uppercase tracking-wider text-[#B91C1C] dark:bg-red-950/40 dark:text-red-300 mb-2.5">
              LOVED BY SHOPKEEPERS
            </span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-950 dark:text-white tracking-tight">
              Real stories from real businesses across India.
            </h2>
            <p className="mt-3 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 leading-relaxed">
              See how modern retailers and merchants recover credit and save hours of ledger reconciliation every week.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            
            {/* Review 1: Ravi Kirana */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <div>
                <div className="flex gap-1 text-amber-400 mb-3.5">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                  "Earlier I lost track of small bills in rough notebooks. Now every rupee is clear on my phone, and customers pay quickly when they receive the WhatsApp reminder."
                </p>
              </div>
              <div className="mt-6 flex items-center gap-3 border-t border-slate-200/60 dark:border-slate-800/80 pt-4">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-tr from-[#991B1B] to-red-500 text-xs font-black text-white">
                  RK
                </span>
                <div>
                  <h4 className="text-xs font-black text-slate-950 dark:text-white">
                    Ravi Kirana
                  </h4>
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Retail Store Owner • Delhi
                  </p>
                </div>
              </div>
            </div>

            {/* Review 2: Meena Textiles */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <div>
                <div className="flex gap-1 text-amber-400 mb-3.5">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                  "Payment reminders saved me hours of awkward calling. My pending collection improved by 40% in just two weeks of using AI Digital Khata."
                </p>
              </div>
              <div className="mt-6 flex items-center gap-3 border-t border-slate-200/60 dark:border-slate-800/80 pt-4">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-tr from-[#991B1B] to-red-500 text-xs font-black text-white">
                  MT
                </span>
                <div>
                  <h4 className="text-xs font-black text-slate-950 dark:text-white">
                    Meena Textiles
                  </h4>
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Wholesale Business • Surat
                  </p>
                </div>
              </div>
            </div>

            {/* Review 3: Anil General Store */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAF8F5] p-6 text-left shadow-sm transition duration-150 hover:-translate-y-1 hover:shadow-md dark:border-slate-800 dark:bg-slate-950">
              <div>
                <div className="flex gap-1 text-amber-400 mb-3.5">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                  "The biometric face unlock and fingerprint protection give total peace of mind at the counter. Fast, reliable, and very simple to use."
                </p>
              </div>
              <div className="mt-6 flex items-center gap-3 border-t border-slate-200/60 dark:border-slate-800/80 pt-4">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-tr from-[#991B1B] to-red-500 text-xs font-black text-white">
                  AS
                </span>
                <div>
                  <h4 className="text-xs font-black text-slate-950 dark:text-white">
                    Anil General Store
                  </h4>
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Supermarket • Hyderabad
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 6. DARK SLATE CTA BANNER */}
      <section className="relative w-full py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-slate-950 p-8 sm:p-12 md:p-14 text-white shadow-2xl relative overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-6 sm:gap-8 border border-slate-800">
            
            <div className="text-left max-w-2xl">
              <span className="inline-block px-3 py-1 rounded-full bg-red-600/30 text-red-300 text-[11px] font-black uppercase tracking-wider mb-2.5">
                100% Free Forever
              </span>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight">
                Ready to digitize your bahi-khata?
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Join thousands of store owners simplifying credit, stopping ledger losses, and growing their business.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  onMouseEnter={() => preloadRoute('dashboard')}
                  onFocus={() => preloadRoute('dashboard')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-slate-950 hover:bg-slate-100 px-6 py-3.5 text-xs sm:text-sm font-bold shadow-lg transition duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <span>Open My Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    onMouseEnter={() => preloadRoute('register')}
                    onFocus={() => preloadRoute('register')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-slate-950 hover:bg-slate-100 px-6 py-3.5 text-xs sm:text-sm font-bold shadow-lg transition duration-150 active:scale-[0.98] cursor-pointer flex-1"
                  >
                    <span>Start Free</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    onMouseEnter={() => preloadRoute('login')}
                    onFocus={() => preloadRoute('login')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-transparent hover:bg-white/10 text-white px-6 py-3.5 text-xs sm:text-sm font-bold transition duration-150 active:scale-[0.98] cursor-pointer flex-1"
                  >
                    <span>Log In</span>
                  </button>
                </>
              )}
            </div>

          </div>
        </div>
      </section>

      {/* 7. MINIMAL FOOTER */}
      <footer className="border-t border-slate-200/80 bg-white py-8 transition-colors duration-200 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:flex-row text-center sm:text-left">
          
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#B91C1C] text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <span className="text-sm font-black text-slate-900 dark:text-white">
              AI Digital Khata
            </span>
          </div>

          <div className="text-[11px] sm:text-xs">
            © 2026 AI Digital Khata 
          </div>

        </div>
      </footer>

    </div>
  );
};

export default LandingPage;
