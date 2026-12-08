import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import API, { getCachedData } from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { isPrimaryOwner } from '../utils/permissions';
import { useLanguage } from '../context/LanguageContext';
import { Capacitor } from '@capacitor/core';
import { BiometricService } from '../services/biometricService';
import Header from '../components/Layout/Header';
import { toast } from 'react-toastify';
import { 
  HiPlus, HiEye, HiEyeOff, HiOutlineX, 
  HiOutlineFingerPrint,
  HiOutlineShieldCheck,
  HiOutlineMicrophone,
  HiOutlineBookOpen,
  HiOutlineBell,
  HiOutlineDatabase,
  HiOutlineSparkles,
  HiOutlineCheckCircle
} from 'react-icons/hi';
import Logo from '../components/Common/Logo';
import { FaQrcode } from 'react-icons/fa';
import { 
  FiCloud, 
  FiRefreshCw, 
  FiDownload, 
  FiUpload, 
  FiCheckCircle, 
  FiAlertTriangle, 
  FiSmartphone, 
  FiMapPin, 
  FiAlertOctagon,
  FiClock
} from 'react-icons/fi';
import { Shield, Fingerprint as LucideFingerprint, Scan as LucideScan, Lock as LucideLock } from 'lucide-react';
import { loadFaceApiModels, detectFaceInVideo, getFaceAngle, compareDescriptors } from '../utils/biometricScanner';

// Helper to safely convert raw ASCII SVG to a standard Base64 Data URL
const svgToBase64 = (svgMarkup) => {
  return `data:image/svg+xml;base64,${btoa(svgMarkup.trim())}`;
};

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

const FingerprintIcon = ({ className = "w-12 h-12" }) => (
  <svg className={`${className} text-orange`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 11c0-1.105-1.343-2-3-2s-3 .895-3 2M12 11c0 1.105 1.343 2 3 2s3-.895 3-2M12 11V7a3 3 0 10-6 0v4M12 11v4a3 3 0 106 0v-4m-6 8a7 7 0 100-14 7 7 0 000 14z" />
  </svg>
);

const FaceIdIcon = ({ className = "w-12 h-12" }) => {
  const ticks = Array.from({ length: 60 }).map((_, i) => {
    const angle = (i * 360) / 60;
    return (
      <line
        key={i}
        x1="24"
        y1="1.5"
        x2="24"
        y2="4"
        transform={`rotate(${angle} 24 24)`}
        stroke="currentColor"
        strokeWidth="0.8"
        strokeLinecap="round"
      />
    );
  });

  return (
    <svg className={`${className} text-orange`} viewBox="0 0 48 48" fill="none">
      <g opacity="0.8">
        {ticks}
      </g>
      <circle cx="24" cy="24" r="10" stroke="currentColor" strokeWidth="1.2" />
      <line x1="21.5" y1="21.5" x2="21.5" y2="23.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="26.5" y1="21.5" x2="26.5" y2="23.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M24 21.5v3.5a1 1 0 0 0 1 1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21.5 28.5a2.5 2.5 0 0 0 5 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
};

const FaceBiometricGrid = () => (
  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
    {/* Concentric target circles */}
    <div className="absolute w-24 h-24 rounded-full border border-dashed border-orange/40 animate-[spin_20s_linear_infinite]" />
    <div className="absolute w-28 h-28 rounded-full border border-dashed border-orange/20 animate-[spin_30s_linear_infinite_reverse]" />
    {/* Scanner target corners */}
    <div className="absolute inset-0 p-3 flex flex-col justify-between">
      <div className="flex justify-between">
        <div className="w-3 h-3 border-t-2 border-l-2 border-orange/70" />
        <div className="w-3 h-3 border-t-2 border-r-2 border-orange/70" />
      </div>
      <div className="flex justify-between">
        <div className="w-3 h-3 border-b-2 border-l-2 border-orange/70" />
        <div className="w-3 h-3 border-b-2 border-r-2 border-orange/70" />
      </div>
    </div>
  </div>
);

const scanStyles = `
  @keyframes drawCheck {
    to {
      stroke-dashoffset: 0;
    }
  }
  @keyframes scaleUp {
    0% { transform: scale(1); }
    50% { transform: scale(1.15); }
    100% { transform: scale(1); }
  }
  @keyframes scanLine {
    0% { top: 0%; }
    50% { top: 100%; }
    100% { top: 0%; }
  }
  @keyframes ripple {
    0% { transform: scale(1); opacity: 0.8; }
    50% { transform: scale(1.35); opacity: 0.3; }
    100% { transform: scale(1.7); opacity: 0; }
  }
  .animate-draw-check {
    stroke-dasharray: 50;
    stroke-dashoffset: 50;
    animation: drawCheck 0.6s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }
  .animate-success-circle {
    animation: scaleUp 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
  }
  .animate-scan-line {
    animation: scanLine 2.5s ease-in-out infinite;
  }
  .animate-ripple {
    animation: ripple 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }
`;

const storeSvg = `
<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="50" fill="#E0F2FE"/>
  <rect x="25" y="55" width="50" height="25" rx="2" fill="#0EA5E9"/>
  <path d="M20 45h60l-5 12H25l-5-12z" fill="#0284C7"/>
  <path d="M20 45l5-8h50l5 8H20z" fill="#0369A1"/>
  <rect x="42" y="62" width="16" height="18" rx="1" fill="#F8FAFC"/>
  <circle cx="46" cy="71" r="1.5" fill="#64748B"/>
  <rect x="29" y="62" width="10" height="10" rx="1" fill="#38BDF8"/>
  <rect x="61" y="62" width="10" height="10" rx="1" fill="#38BDF8"/>
</svg>
`;

const maleSvg = `
<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="50" fill="#E6F4F1"/>
  <path d="M22 82c0-8 8-15 17-17h22c9 0 17 7 17 15v6H22v-6z" fill="#0D9488"/>
  <rect x="45" y="52" width="10" height="12" fill="#F3B395"/>
  <circle cx="50" cy="42" r="16" fill="#F8C4AD"/>
  <path d="M34 38c2-10 10-14 16-14s14 4 16 14c-1-5-6-8-16-8s-15 3-16 8z" fill="#2E2219"/>
  <path d="M33 38c0-3 3-8 8-10h18c5 2 8 7 8 10v4h-4c-2-3-6-4-10-4s-8 1-10 4h-2v-4z" fill="#2E2219"/>
  <circle cx="45" cy="42" r="1.8" fill="#2E2219"/>
  <circle cx="55" cy="42" r="1.8" fill="#2E2219"/>
  <path d="M47 48.5c1.5 1.5 4.5 1.5 6 0" stroke="#2E2219" stroke-width="1.8" stroke-linecap="round"/>
</svg>
`;

const femaleSvg = `
<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="50" fill="#FDF2F8"/>
  <path d="M22 82c0-8 8-15 17-17h22c9 0 17 7 17 15v6H22v-6z" fill="#EC4899"/>
  <rect x="45" y="52" width="10" height="12" fill="#F3B395"/>
  <circle cx="50" cy="42" r="16" fill="#F8C4AD"/>
  <path d="M34 44c-1-8 4-16 16-16s17 8 16 16c0 10-2 15-4 17-2-6-5-9-12-9s-10 3-12 9c-2-2-4-7-4-17z" fill="#4B3621"/>
  <path d="M34 35c3-6 10-7 16-7s13 1 16 7" stroke="#4B3621" stroke-width="3" stroke-linecap="round"/>
  <circle cx="45" cy="42" r="1.8" fill="#2E2219"/>
  <circle cx="55" cy="42" r="1.8" fill="#2E2219"/>
  <path d="M47 48.5c1.5 1.5 4.5 1.5 6 0" stroke="#2E2219" stroke-width="1.8" stroke-linecap="round"/>
</svg>
`;

const ledgerSvg = `
<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="50" fill="#FFFBEB"/>
  <rect x="30" y="28" width="40" height="48" rx="4" fill="#F59E0B"/>
  <rect x="34" y="28" width="36" height="48" rx="2" fill="#D97706"/>
  <rect x="26" y="34" width="8" height="3" rx="1.5" fill="#9CA3AF"/>
  <rect x="26" y="44" width="8" height="3" rx="1.5" fill="#9CA3AF"/>
  <rect x="26" y="54" width="8" height="3" rx="1.5" fill="#9CA3AF"/>
  <rect x="26" y="64" width="8" height="3" rx="1.5" fill="#9CA3AF"/>
  <path d="M44 42h12M44 47h9M49 42c3.5 0 5 2 5 4s-1.5 4-5 4h-4l6 7" stroke="#FFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

const presets = [
  { label: 'Store', value: svgToBase64(storeSvg) },
  { label: 'Male Merchant', value: svgToBase64(maleSvg) },
  { label: 'Female Merchant', value: svgToBase64(femaleSvg) },
  { label: 'Ledger Book', value: svgToBase64(ledgerSvg) }
];

const versionFeatures = [
  {
    title: 'Biometric & PIN Security',
    tag: 'Bank-Grade',
    desc: '4-Digit PIN lock, WebAuthn Fingerprint, AI Face ID, and inactivity protection.',
    icon: <HiOutlineShieldCheck className="w-5 h-5" />,
    iconBg: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 border-emerald-500/20',
    tagClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
    hoverBorder: 'hover:border-emerald-400/50 dark:hover:border-emerald-500/40'
  },
  {
    title: 'AI Voice Ledger Entries',
    tag: 'Voice AI',
    desc: 'Hands-free multilingual speech entry supporting Hindi, Telugu, and English.',
    icon: <HiOutlineMicrophone className="w-5 h-5" />,
    iconBg: 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 border-rose-500/20',
    tagClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800/60',
    hoverBorder: 'hover:border-rose-400/50 dark:hover:border-rose-500/40'
  },
  {
    title: 'Real-time Udhar & Jama Ledger',
    tag: 'Core Ledger',
    desc: 'Instant balance tracking with automated risk prediction (Trusted, Delay, Risky).',
    icon: <HiOutlineBookOpen className="w-5 h-5" />,
    iconBg: 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400 border-indigo-500/20',
    tagClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60',
    hoverBorder: 'hover:border-indigo-400/50 dark:hover:border-indigo-500/40'
  },
  {
    title: '1-Tap WhatsApp & Reminders',
    tag: 'Automation',
    desc: 'Direct payment reminder messages sent via WhatsApp web and instant email alerts.',
    icon: <HiOutlineBell className="w-5 h-5" />,
    iconBg: 'bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400 border-amber-500/20',
    tagClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
    hoverBorder: 'hover:border-amber-400/50 dark:hover:border-amber-500/40'
  },
  {
    title: 'Encrypted Cloud & Auto Backup',
    tag: 'Cloud Sync',
    desc: 'Secure data synchronization with automated database backup and JSON exports.',
    icon: <HiOutlineDatabase className="w-5 h-5" />,
    iconBg: 'bg-sky-500/10 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400 border-sky-500/20',
    tagClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800/60',
    hoverBorder: 'hover:border-sky-400/50 dark:hover:border-sky-500/40'
  },
  {
    title: 'Adaptive Light & Dark Mode',
    tag: 'Adaptive UI',
    desc: 'Seamless theme switching optimized for all lighting conditions and battery saving.',
    icon: <HiOutlineSparkles className="w-5 h-5" />,
    iconBg: 'bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400 border-purple-500/20',
    tagClass: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800/60',
    hoverBorder: 'hover:border-purple-400/50 dark:hover:border-purple-500/40'
  }
];

const SettingsPage = () => {
  const { user, updateUser, logout } = useAuth();
  const isFamilyMember = Boolean(user && !isPrimaryOwner(user));
  const { t } = useLanguage();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [activeTab, setActiveTab] = useState('profile');
  
  const [form, setForm] = useState({
    name: user?.name || '',
    storeName: user?.storeName || '',
    phone: user?.phone || '',
    upiId: user?.upiId || '',
    avatar: user?.avatar || '',
    profileId: user?.profileId || '',
  });
  const [saving, setSaving] = useState(false);

  // New features states - cached for 0ms hydration
  const [trashedCustomers, setTrashedCustomers] = useState(() => getCachedData('/customers/trash')?.data || []);
  const [loadingTrash, setLoadingTrash] = useState(() => !getCachedData('/customers/trash'));
  const [loginActivities, setLoginActivities] = useState(() => getCachedData('/auth/login-activities')?.data || []);
  const [loadingActivities, setLoadingActivities] = useState(() => !getCachedData('/auth/login-activities'));
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [processingActivity, setProcessingActivity] = useState(false);
  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [locking, setLocking] = useState(false);

  // Cloud backup states
  const [backingUpCloud, setBackingUpCloud] = useState(false);
  const [restoringCloud, setRestoringCloud] = useState(false);
  const [cloudBackupInfo, setCloudBackupInfo] = useState(() => getCachedData('/backup/status')?.backupInfo || null);
  const [loadingCloudBackup, setLoadingCloudBackup] = useState(() => !getCachedData('/backup/status'));

  // Custom confirmation modal state
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: '',
    cancelText: '',
    onConfirm: null,
    isDanger: false
  });

  const triggerConfirm = ({ title, message, confirmText, cancelText, onConfirm, isDanger = false }) => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      confirmText: confirmText || 'Proceed',
      cancelText: cancelText || 'Cancel',
      onConfirm: () => {
        onConfirm();
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      },
      isDanger
    });
  };

  const fetchTrash = async () => {
    setLoadingTrash(true);
    try {
      const { data } = await API.get('/customers/trash');
      setTrashedCustomers(data.data || []);
    } catch (err) {
      console.error('Failed to fetch trash bin:', err);
    } finally {
      setLoadingTrash(false);
    }
  };

  const fetchLoginActivities = async () => {
    setLoadingActivities(true);
    try {
      const { data } = await API.get('/auth/login-activities');
      setLoginActivities(data.data || []);
    } catch (err) {
      console.error('Failed to fetch login activities:', err);
    } finally {
      setLoadingActivities(false);
    }
  };

  const handleRemoveDevice = async () => {
    if (!selectedActivity) return;
    setProcessingActivity(true);
    try {
      const { data } = await API.delete(`/auth/login-activities/${selectedActivity._id}`);
      setLoginActivities(data.data || []);
      toast.success('Device session removed successfully');
      setShowActivityModal(false);
      
      if (selectedActivity.isCurrent) {
        toast.info('Current device session removed. Logging out...');
        setTimeout(() => {
          logout();
          navigate('/login');
        }, 1500);
      }
    } catch (err) {
      toast.error('Failed to remove device session');
    } finally {
      setProcessingActivity(false);
    }
  };

  const handleBlockDevice = async () => {
    if (!selectedActivity) return;
    setProcessingActivity(true);
    try {
      const { data } = await API.post(`/auth/login-activities/${selectedActivity._id}/block`);
      setLoginActivities(data.data || []);
      toast.success('Device blocked successfully');
      setShowActivityModal(false);
      
      if (selectedActivity.isCurrent) {
        toast.info('Current device blocked. Logging out...');
        setTimeout(() => {
          logout();
          navigate('/login');
        }, 1500);
      }
    } catch (err) {
      toast.error('Failed to block device');
    } finally {
      setProcessingActivity(false);
    }
  };

  const fetchCloudBackupStatus = async () => {
    setLoadingCloudBackup(true);
    try {
      const { data } = await API.get('/backup/status');
      if (data.success && data.hasBackup) {
        setCloudBackupInfo(data.backupInfo);
      } else {
        setCloudBackupInfo(null);
      }
    } catch (err) {
      console.error('Failed to fetch cloud backup status:', err);
    } finally {
      setLoadingCloudBackup(false);
    }
  };

  useEffect(() => {
    if (isFamilyMember) return;
    fetchTrash();
    fetchLoginActivities();
    fetchCloudBackupStatus();
  }, [isFamilyMember]);

  const handleRestoreCustomer = async (id) => {
    try {
      const { data } = await API.post(`/customers/${id}/restore`);
      toast.success(data.message || 'Customer restored successfully');
      fetchTrash();
    } catch (err) {
      toast.error('Failed to restore customer');
    }
  };

  const handleCreateBackup = async () => {
    setBackingUp(true);
    try {
      const { data } = await API.post('/backup/create');
      toast.success('Database backup completed successfully.');
      
      const blob = new Blob([JSON.stringify(data.payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = data.filename || 'udhaar_backup.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Failed to create data backup.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleCreateCloudBackup = async () => {
    setBackingUpCloud(true);
    try {
      const { data } = await API.post('/backup/cloud-create');
      toast.success('Cloud backup created successfully.');
      if (data.success) {
        setCloudBackupInfo(data.backupInfo);
      }
    } catch (err) {
      toast.error('Failed to create cloud backup.');
    } finally {
      setBackingUpCloud(false);
    }
  };

  const handleRestoreCloudBackup = async () => {
    if (!cloudBackupInfo) {
      toast.error('No cloud backup found.');
      return;
    }
    triggerConfirm({
      title: 'Confirm Cloud Restoration',
      message: 'Restoring from cloud backup will overwrite all your current customers, transactions, and cashbook records. This action cannot be undone. Are you sure you want to proceed?',
      confirmText: 'Restore Now',
      isDanger: true,
      onConfirm: async () => {
        setRestoringCloud(true);
        try {
          const { data } = await API.post('/backup/cloud-restore');
          toast.success(`Data restored successfully: ${data.summary.customers} customers restored!`);
          setTimeout(() => {
            window.location.reload();
          }, 1500);
        } catch (err) {
          toast.error('Failed to restore cloud backup.');
          setRestoringCloud(false);
        }
      }
    });
  };

  const handleRestoreBackup = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Reset file input value
    e.target.value = '';

    triggerConfirm({
      title: 'Confirm Local Restoration',
      message: 'Restoring from a local backup file will overwrite all your current customers, transactions, and cashbook records. This action cannot be undone. Are you sure you want to proceed?',
      confirmText: 'Restore Now',
      isDanger: true,
      onConfirm: async () => {
        setRestoring(true);
        try {
          const reader = new FileReader();
          reader.onload = async (event) => {
            try {
              const backupData = JSON.parse(event.target.result);
              const { data } = await API.post('/backup/restore', { backupData });
              toast.success(`Data restored successfully: ${data.summary.customers} customers restored!`);
              
              setTimeout(() => {
                window.location.reload();
              }, 1500);
            } catch (jsonErr) {
              toast.error('Invalid JSON file format.');
              setRestoring(false);
            }
          };
          reader.readAsText(file);
        } catch (err) {
          toast.error('Failed to restore backup.');
          setRestoring(false);
        }
      }
    });
  };

  const handleEmergencyLock = async () => {
    triggerConfirm({
      title: 'ACTIVATE EMERGENCY LOCK?',
      message: 'This will immediately log out all devices using this account and expire your password. You will need to reset your password via email to log back in. Are you sure you want to proceed?',
      confirmText: 'Activate Lock',
      cancelText: 'Cancel',
      isDanger: true,
      onConfirm: async () => {
        setLocking(true);
        try {
          await API.post('/auth/emergency-lock');
          toast.success('Emergency Lock Activated! Redirecting...');
          setTimeout(() => {
            logout();
            navigate('/login');
          }, 2000);
        } catch (err) {
          toast.error('Failed to activate Emergency Lock');
          setLocking(false);
        }
      }
    });
  };

  // Real-Time Biometric Registration States
  const [deviceSupportsBio, setDeviceSupportsBio] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerStep, setRegisterStep] = useState('choice'); // 'choice' | 'scanning_face' | 'success' | 'fingerprint'
  const [activeFaceAngle, setActiveFaceAngle] = useState('front'); // 'front' | 'left' | 'right'
  const [faceScanStatus, setFaceScanStatus] = useState('Position your face in the circle');
  const [registrationProgress, setRegistrationProgress] = useState(0);
  const [faceTemplates, setFaceTemplates] = useState({ front: '', left: '', right: '' });

  const registerCanvasRef = useRef(null);
  const registerFrameId = useRef(null);
  const [registerStream, setRegisterStream] = useState(null);

  // UPI Lock States
  const [isUpiUnlocked, setIsUpiUnlocked] = useState(false);
  const [upiView, setUpiView] = useState('lock'); // 'lock' | 'otp' | 'form'
  const [verifyPasswordInput, setVerifyPasswordInput] = useState('');
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [upiIdInput, setUpiIdInput] = useState(user?.upiId || '');
  const [savingUpi, setSavingUpi] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    const checkBiometricSupport = async () => {
      if (window.PublicKeyCredential) {
        try {
          const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          setDeviceSupportsBio(available);
        } catch (e) {
          setDeviceSupportsBio(false);
        }
      }
    };
    checkBiometricSupport();
  }, []);

  const [unlockSuccess, setUnlockSuccess] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const videoRef = useRef(null);
  const [showUnlockSimulateModal, setShowUnlockSimulateModal] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const verifyBiometricOnServer = useCallback(async (credentialId) => {
    setVerifyingPassword(true);
    try {
      await API.post('/auth/verify-biometric', { credentialId });
      setUnlockSuccess(true);
      setShowUnlockSimulateModal(true);
      
      setTimeout(() => {
        setIsUpiUnlocked(true);
        setUpiView('form');
        setShowUnlockSimulateModal(false);
        setUnlockSuccess(false);
        toast.success('UPI ID settings unlocked');
      }, 1500);
    } catch {
      toast.error('Biometric authentication failed');
    } finally {
      setVerifyingPassword(false);
    }
  }, []);

  const handleBiometricAuth = useCallback(async () => {
    if (!user?.isBiometricEnabled) return;

    if (deviceSupportsBio) {
      try {
        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);
        
        let credentialIdBuffer;
        if (user.biometricCredentialId.startsWith('mock-')) {
          credentialIdBuffer = new TextEncoder().encode(user.biometricCredentialId);
        } else {
          try {
            credentialIdBuffer = base64urlToUint8Array(user.biometricCredentialId);
          } catch {
            credentialIdBuffer = new TextEncoder().encode(user.biometricCredentialId);
          }
        }

        const getOptions = {
          publicKey: {
            challenge,
            rpId: window.location.hostname,
            allowCredentials: [{
              id: credentialIdBuffer,
              type: 'public-key'
            }],
            userVerification: 'required',
            timeout: 60000
          }
        };

        const credential = await navigator.credentials.get(getOptions);
        if (credential) {
          await verifyBiometricOnServer(user.biometricCredentialId);
        }
      } catch (err) {
        console.warn("WebAuthn verification error, falling back to simulated prompt:", err);
        setShowUnlockSimulateModal(true);
      }
    } else {
      setShowUnlockSimulateModal(true);
    }
  }, [user, deviceSupportsBio, verifyBiometricOnServer]);

  const startUnlockSimulation = useCallback(async () => {
    const isFaceId = Boolean(user?.biometricCredentialId?.startsWith('face-id-') || user?.biometricFaceTemplate);
    let stream = null;

    if (isFaceId) {
      try {
        const loaded = await loadFaceApiModels();
        if (!loaded) {
          toast.error('Failed to load Face ID models');
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' } });
        setCameraStream(stream);
        setSimulating(true);
        
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play();
          }
        }, 150);

        let checkCount = 0;
        let consecutiveMatches = 0;

        const processVerificationFrame = async () => {
          if (!videoRef.current || videoRef.current.paused || videoRef.current.ended) {
            registerFrameId.current = requestAnimationFrame(processVerificationFrame);
            return;
          }

          const detection = await detectFaceInVideo(videoRef.current);
          if (!detection) {
            checkCount++;
            if (checkCount > 60) {
              if (stream) {
                stream.getTracks().forEach(track => track.stop());
              }
              setCameraStream(null);
              setSimulating(false);
              setShowUnlockSimulateModal(false);
              toast.error('Face verification timed out: No face detected');
              return;
            }
            registerFrameId.current = requestAnimationFrame(processVerificationFrame);
            return;
          }

          let registeredTemplate = user?.biometricFaceTemplate;
          if (registeredTemplate) {
            try {
              const parsed = JSON.parse(registeredTemplate);
              if (parsed && typeof parsed === 'object' && parsed.front) {
                registeredTemplate = parsed.front;
              }
            } catch {
              // Not an object
            }
          }

          const { matched } = compareDescriptors(detection.descriptor, registeredTemplate);
          if (matched) {
            consecutiveMatches++;
            if (consecutiveMatches >= 2) {
              if (registerFrameId.current) {
                cancelAnimationFrame(registerFrameId.current);
                registerFrameId.current = null;
              }
              if (stream) {
                stream.getTracks().forEach(track => track.stop());
              }
              setCameraStream(null);
              setSimulating(false);
              setShowUnlockSimulateModal(false);
              await verifyBiometricOnServer(user.biometricCredentialId);
              return;
            }
          } else {
            consecutiveMatches = 0;
            checkCount++;
            if (checkCount > 60) {
              if (stream) {
                stream.getTracks().forEach(track => track.stop());
              }
              setCameraStream(null);
              setSimulating(false);
              setShowUnlockSimulateModal(false);
              toast.error('Face verification failed: Identity not matched');
              return;
            }
          }

          registerFrameId.current = requestAnimationFrame(processVerificationFrame);
        };

        registerFrameId.current = requestAnimationFrame(processVerificationFrame);

      } catch (err) {
        console.error("Camera access failed:", err);
        toast.error("Camera access is required for Face ID verification");
        return;
      }
    } else {
      // Genuine WebAuthn hardware biometric verification
      if (!deviceSupportsBio) {
        toast.error('Fingerprint sensor is not supported or not set up on this device. Please use Face ID or your password.');
        setShowUnlockSimulateModal(false);
        return;
      }

      try {
        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);
        const getOptions = {
          publicKey: {
            challenge,
            rpId: window.location.hostname,
            userVerification: 'required',
            timeout: 60000
          }
        };
        const credential = await navigator.credentials.get(getOptions);
        if (credential) {
          setShowUnlockSimulateModal(false);
          await verifyBiometricOnServer(user.biometricCredentialId || credential.id);
        } else {
          setShowUnlockSimulateModal(false);
          toast.error('Fingerprint verification failed.');
        }
      } catch (err) {
        console.warn('Fingerprint verification error:', err);
        setShowUnlockSimulateModal(false);
        toast.error('Fingerprint verification failed or canceled.');
      }
    }
  }, [user, deviceSupportsBio, verifyBiometricOnServer]);

  const handleCloseUnlockModal = useCallback(() => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setSimulating(false);
    setShowUnlockSimulateModal(false);
  }, [cameraStream]);

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  // Auto trigger biometrics when mobile drawer opens if enabled
  useEffect(() => {
    if (mobileDrawerOpen && upiView === 'lock' && user?.isBiometricEnabled) {
      const timer = setTimeout(() => {
        handleBiometricAuth();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [mobileDrawerOpen, upiView, user, handleBiometricAuth]);

  const handleVerifyPassword = async (e) => {
    e.preventDefault();
    setVerifyingPassword(true);
    try {
      await API.post('/auth/verify-password', { password: verifyPasswordInput });
      setIsUpiUnlocked(true);
      setUpiView('form');
      toast.success('UPI ID settings unlocked');
    } catch (err) {
      if (err.response?.data?.requireEmailOtp) {
        setUpiView('otp');
        setOtpInput('');
        toast.info('Verification OTP sent to your registered email address.');
      } else {
        toast.error(err.response?.data?.message || 'Incorrect password.');
      }
    } finally {
      setVerifyingPassword(false);
    }
  };

  const handleForgotModalPassword = async () => {
    setSendingResetLink(true);
    try {
      await API.post('/auth/forgot-password', { email: user.email });
      toast.success(`Password reset link sent to ${user.email}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send password reset email.');
    } finally {
      setSendingResetLink(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setVerifyingOtp(true);
    try {
      await API.post('/auth/verify-email-otp', { otp: otpInput });
      setIsUpiUnlocked(true);
      setUpiView('form');
      toast.success('UPI ID settings unlocked');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSaveUpi = async (e) => {
    e.preventDefault();
    setSavingUpi(true);
    try {
      const { data } = await API.put('/auth/me', {
        ...form,
        upiId: upiIdInput
      });
      updateUser(data.data);
      setForm(prev => ({ ...prev, upiId: upiIdInput }));
      toast.success('UPI ID updated successfully');
      setMobileDrawerOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update UPI ID');
    } finally {
      setSavingUpi(false);
    }
  };

  const renderUpiSettingsContent = () => {
    return (
      <div className="text-left">
        {/* Lock View */}
        {!isUpiUnlocked && upiView === 'lock' && (
          <form onSubmit={handleVerifyPassword} className="space-y-5">
            <div className="flex items-start gap-3 p-4 bg-light-cream/40 border border-soft-gray rounded-xl">
              <div className="w-9 h-9 rounded-lg bg-orange/10 flex items-center justify-center text-orange flex-shrink-0 mt-0.5">
                <LucideLock size={18} />
              </div>
              <div>
                <h4 className="text-xs font-bold text-deep-navy m-0">Security Unlock Required</h4>
                <p className="text-[10px] text-slate-gray m-0 mt-1 leading-relaxed">
                  UPI settings routing controls settlement payments. Please enter your password to unlock.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="block text-[10px] font-bold text-slate-gray uppercase tracking-wider">Account Password</label>
                <button
                  type="button"
                  disabled={sendingResetLink}
                  onClick={handleForgotModalPassword}
                  className="text-[10px] font-bold text-orange hover:text-orange-hover cursor-pointer border-none bg-transparent p-0 transition-colors disabled:opacity-50"
                >
                  {sendingResetLink ? 'Sending Link...' : 'Forgot Password?'}
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  type={showModalPassword ? "text" : "password"}
                  required
                  placeholder="Enter login password"
                  value={verifyPasswordInput}
                  onChange={(e) => setVerifyPasswordInput(e.target.value)}
                  className="w-full pl-4 pr-12 py-2.5 bg-pure-white border border-soft-gray rounded-xl text-sm focus:outline-none focus:border-orange transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowModalPassword(!showModalPassword)}
                  className="absolute right-3 text-slate-gray/70 hover:text-deep-navy cursor-pointer flex items-center justify-center p-1.5 hover:bg-soft-gray/20 rounded-lg transition-all border-none bg-none"
                >
                  {showModalPassword ? <HiEye size={18} /> : <HiEyeOff size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={verifyingPassword}
              className="w-full py-2.5 bg-orange hover:bg-orange-hover text-white font-bold text-xs rounded-xl border-none cursor-pointer shadow-sm transition-colors flex items-center justify-center"
            >
              {verifyingPassword ? (
                <span className="w-4 h-4 border-2 border-pure-white border-t-transparent rounded-full animate-spin" />
              ) : (
                'Verify & Unlock'
              )}
            </button>

            {user?.isBiometricEnabled && (
              <div className="flex flex-col items-center justify-center pt-4 border-t border-soft-gray/50 mt-4">
                <span className="text-[10px] font-bold text-slate-gray uppercase tracking-wider mb-2.5">Or Unlock With Biometrics</span>
                <button
                  type="button"
                  onClick={handleBiometricAuth}
                  disabled={verifyingPassword}
                  className="w-12 h-12 rounded-full bg-orange/10 border border-orange/20 flex items-center justify-center text-orange hover:bg-orange hover:text-white hover:scale-105 active:scale-95 transition-all shadow-sm cursor-pointer disabled:opacity-50"
                  title="Unlock with Fingerprint or Face ID"
                >
                  <HiOutlineFingerPrint size={24} />
                </button>
              </div>
            )}
          </form>
        )}

        {/* OTP Verification View */}
        {!isUpiUnlocked && upiView === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="flex items-start gap-3 p-4 bg-red-give/10 border border-red-give/20 rounded-xl">
              <div className="w-9 h-9 rounded-lg bg-red-give/10 flex items-center justify-center text-red-give flex-shrink-0 mt-0.5">
                <LucideLock size={18} />
              </div>
              <div>
                <h4 className="text-xs font-bold text-deep-navy m-0">Email Verification Required</h4>
                <p className="text-[10px] text-slate-gray m-0 mt-1 leading-relaxed">
                  We've sent a 6-digit verification code to your email. Enter it below to unlock.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-gray uppercase tracking-wider">6-Digit Verification Code</label>
              <input
                type="text"
                required
                maxLength={6}
                placeholder="e.g. 123456"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-2.5 bg-pure-white border border-soft-gray rounded-xl text-sm text-center font-bold tracking-[8px] focus:outline-none focus:border-orange transition-all"
                autoFocus
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={verifyingOtp}
                className="flex-1 py-2.5 bg-orange hover:bg-orange-hover text-white font-bold text-xs rounded-xl border-none cursor-pointer shadow-sm transition-colors flex items-center justify-center"
              >
                {verifyingOtp ? (
                  <span className="w-4 h-4 border-2 border-pure-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  'Verify Code'
                )}
              </button>
              <button
                type="button"
                onClick={() => setUpiView('lock')}
                className="flex-1 py-2.5 bg-transparent border border-soft-gray text-slate-gray font-semibold text-xs rounded-xl cursor-pointer hover:bg-soft-white transition-colors"
              >
                Back
              </button>
            </div>
          </form>
        )}

        {/* Unlocked Form / QR View */}
        {isUpiUnlocked && upiView === 'form' && (
          <form onSubmit={handleSaveUpi} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-gray uppercase tracking-wider">Your UPI ID (VPA)</label>
              <input
                type="text"
                required
                placeholder="e.g., storeowner@upi"
                value={upiIdInput}
                onChange={(e) => setUpiIdInput(e.target.value)}
                className="w-full px-4 py-2.5 bg-pure-white border border-soft-gray rounded-xl text-sm focus:outline-none focus:border-orange transition-all"
              />
              <p className="text-[9.5px] text-slate-gray leading-relaxed">
                Used to automatically generate secure settlement QR links for ledger transactions.
              </p>
            </div>

            {/* QR Code Preview Block */}
            {upiIdInput && (
              <div className="p-4 bg-light-cream/40 border border-soft-gray rounded-xl flex flex-col items-center gap-3 mt-3 animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="bg-pure-white border border-soft-gray/60 p-2.5 rounded-xl shadow-xs animate-in zoom-in-95 duration-300">
                  <img 
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
                      `upi://pay?pa=${upiIdInput}&pn=${encodeURIComponent(user?.storeName || 'Merchant')}&cu=INR`
                    )}`} 
                    alt="Store UPI QR Code" 
                    className="w-28 h-28 object-contain block bg-pure-white rounded-lg"
                  />
                </div>
                <div className="text-center">
                  <span className="text-[10px] font-bold text-deep-navy block">Store Payment QR Preview</span>
                  <span className="text-[9px] text-slate-gray mt-0.5 block font-mono font-bold text-orange">{upiIdInput}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={savingUpi}
              className="w-full py-2.5 bg-orange hover:bg-orange-hover text-white font-bold text-xs rounded-xl border-none cursor-pointer shadow-sm transition-colors flex items-center justify-center"
            >
              {savingUpi ? (
                <span className="w-4 h-4 border-2 border-pure-white border-t-transparent rounded-full animate-spin" />
              ) : (
                'Save Changes'
              )}
            </button>
          </form>
        )}
      </div>
    );
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setForm({ ...form, avatar: reader.result });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = isFamilyMember
        ? {
            name: form.name,
            phone: form.phone,
            avatar: form.avatar,
            profileId: form.profileId,
          }
        : form;
      const { data } = await API.put('/auth/me', payload);
      updateUser(data.data);
      toast.success(t('profileUpdated'));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  // Refs for tracking active registration values without stale closures in animation frame loops
  const activeFaceAngleRef = useRef('front');
  const registrationProgressRef = useRef(0);
  const faceTemplatesRef = useRef({ front: '', left: '', right: '' });

  const cancelRegisterScan = useCallback(() => {
    if (registerFrameId.current) {
      cancelAnimationFrame(registerFrameId.current);
      registerFrameId.current = null;
    }
    if (registerStream) {
      registerStream.getTracks().forEach(track => track.stop());
      setRegisterStream(null);
    }
  }, [registerStream]);

  const startRegisterCameraScan = async () => {
    activeFaceAngleRef.current = 'front';
    setActiveFaceAngle('front');
    registrationProgressRef.current = 0;
    setRegistrationProgress(0);
    faceTemplatesRef.current = { front: '', left: '', right: '' };
    setFaceTemplates({ front: '', left: '', right: '' });
    setFaceScanStatus('Loading Face ID AI models...');
    setRegisterStep('scanning_face');

    try {
      const loaded = await loadFaceApiModels();
      if (!loaded) {
        toast.error('Failed to load Face ID AI models');
        setRegisterStep('choice');
        return;
      }

      setFaceScanStatus('Look straight at the camera');

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' }
      });
      setRegisterStream(stream);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 150);

      const descriptors = { front: null, left: null, right: null };
      let currentAngle = 'front';
      let currentProgress = 0;

      const processRegisterFrame = async () => {
        if (!videoRef.current || videoRef.current.paused || videoRef.current.ended) {
          registerFrameId.current = requestAnimationFrame(processRegisterFrame);
          return;
        }

        const detection = await detectFaceInVideo(videoRef.current);

        if (!detection) {
          setFaceScanStatus('No Face Detected. Position your face in the circle.');
          currentProgress = Math.max(0, currentProgress - 2);
          setRegistrationProgress(currentProgress);
        } else {
          const angle = getFaceAngle(detection.landmarks);

          if (currentAngle === 'front') {
            setFaceScanStatus('Look straight at the camera (Aligning...)');
            if (angle === 'front') {
              currentProgress = Math.min(33, currentProgress + 4);
              setRegistrationProgress(currentProgress);

              if (currentProgress >= 33) {
                descriptors.front = Array.from(detection.descriptor);
                faceTemplatesRef.current.front = JSON.stringify(descriptors.front);
                setFaceTemplates({ ...faceTemplatesRef.current });
                
                toast.success('Front face captured! Now slowly turn your head to the LEFT.');
                currentAngle = 'left';
                activeFaceAngleRef.current = 'left';
                setActiveFaceAngle('left');
              }
            }
          } else if (currentAngle === 'left') {
            setFaceScanStatus('Slowly turn your head to the LEFT.');
            if (angle === 'left') {
              currentProgress = Math.min(66, currentProgress + 4);
              setRegistrationProgress(currentProgress);

              if (currentProgress >= 66) {
                descriptors.left = Array.from(detection.descriptor);
                faceTemplatesRef.current.left = JSON.stringify(descriptors.left);
                setFaceTemplates({ ...faceTemplatesRef.current });
                
                toast.success('Left angle captured! Now slowly turn your head to the RIGHT.');
                currentAngle = 'right';
                activeFaceAngleRef.current = 'right';
                setActiveFaceAngle('right');
              }
            }
          } else if (currentAngle === 'right') {
            setFaceScanStatus('Slowly turn your head to the RIGHT.');
            if (angle === 'right') {
              currentProgress = Math.min(100, currentProgress + 4);
              setRegistrationProgress(currentProgress);

              if (currentProgress >= 100) {
                descriptors.right = Array.from(detection.descriptor);
                faceTemplatesRef.current.right = JSON.stringify(descriptors.right);
                setFaceTemplates({ ...faceTemplatesRef.current });

                // Successfully captured all three angles
                if (registerFrameId.current) {
                  cancelAnimationFrame(registerFrameId.current);
                  registerFrameId.current = null;
                }
                if (stream) {
                  stream.getTracks().forEach(track => track.stop());
                }
                setRegisterStream(null);

                // Save to backend database
                try {
                  const faceIdCredential = `face-id-${Date.now()}`;
                  const faceTemplateJSON = JSON.stringify({
                    front: descriptors.front,
                    left: descriptors.left,
                    right: descriptors.right
                  });
                  const existingPasskey = (user?.biometricCredentialId && !user.biometricCredentialId.startsWith('face-id-')) 
                    ? user.biometricCredentialId 
                    : faceIdCredential;

                  const { data } = await API.post('/auth/setup-security', {
                    isBiometricEnabled: true,
                    biometricCredentialId: existingPasskey,
                    biometricFaceTemplate: faceTemplateJSON
                  });
                  updateUser(data.data);
                  toast.success('Face ID registered successfully!');
                  setRegisterStep('success');
                } catch (err) {
                  toast.error('Failed to save Face ID settings');
                  setRegisterStep('choice');
                }
                return;
              }
            }
          }
        }

        registerFrameId.current = requestAnimationFrame(processRegisterFrame);
      };

      registerFrameId.current = requestAnimationFrame(processRegisterFrame);

    } catch (err) {
      console.error('Camera stream error:', err);
      toast.error('Unable to access camera for Face ID registration');
    }
  };

  const handleRegisterFingerprint = async () => {
    if (!deviceSupportsBio) {
      toast.error('Fingerprint sensor is not supported or not set up on this device. Please use Face ID or your 4-digit PIN.');
      return;
    }
    
    try {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const createOptions = {
        publicKey: {
          challenge,
          rp: { 
            name: "AI Digital Khata",
            id: window.location.hostname
          },
          user: {
            id: new TextEncoder().encode(user._id),
            name: user.email,
            displayName: user.name
          },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },   // ES256 (Mobile / Mac / Standard)
            { type: "public-key", alg: -257 }  // RS256 (Windows Hello / TPM)
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required"
          },
          timeout: 60000
        }
      };
      
      const credential = await navigator.credentials.create(createOptions);
      if (credential) {
        const { data } = await API.post('/auth/setup-security', {
          isBiometricEnabled: true,
          biometricCredentialId: credential.id
        });
        updateUser(data.data);
        toast.success('Fingerprint registered successfully!');
        setRegisterStep('success');
      }
    } catch (err) {
      console.error('WebAuthn registration error:', err);
      toast.error('Failed to register Fingerprint passkey');
    }
  };

  const handleToggleBiometrics = async () => {
    if (user?.isBiometricEnabled) {
      try {
        const { data } = await API.post('/auth/setup-security', { 
          isBiometricEnabled: false,
          biometricFaceTemplate: '',
          biometricCredentialId: ''
        });
        updateUser(data.data);
        toast.success('Biometric login disabled');
      } catch (err) {
        toast.error('Failed to update biometric setting');
      }
    } else {
      if (Capacitor.isNativePlatform()) {
        try {
          const available = await BiometricService.isAvailable();
          if (!available) {
            toast.error('Native biometrics not available or not configured on this device.');
            return;
          }
          const verified = await BiometricService.authenticate();
          if (verified) {
            const { data } = await API.post('/auth/setup-security', {
              isBiometricEnabled: true,
              biometricCredentialId: 'capacitor-native'
            });
            updateUser(data.data);
            toast.success('Native biometric login enabled successfully!');
          }
        } catch (err) {
          console.error('Native biometric setup error:', err);
          toast.error('Biometric authentication failed or canceled.');
        }
      } else {
        setRegisterStep('choice');
        setShowRegisterModal(true);
      }
    }
  };

  return (
    <>
      <Header
        title={isFamilyMember ? 'My Profile Settings' : t('settings')}
        subtitle={
          isFamilyMember
            ? 'Manage your name, phone number, profile picture, and Profile ID'
            : t('manageProfile')
        }
      />

      {/* Quick Access Feature Navigation Bar (Primary Owner Only) */}
      {!isFamilyMember && (
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all shadow-2xs cursor-pointer shrink-0 ${
              activeTab === 'profile'
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-red-500 hover:text-red-600'
            }`}
          >
            Store Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all shadow-2xs cursor-pointer shrink-0 ${
              activeTab === 'security'
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-red-500 hover:text-red-600'
            }`}
          >
            Security & Biometrics
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all shadow-2xs cursor-pointer shrink-0 ${
              activeTab === 'backup'
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-red-500 hover:text-red-600'
            }`}
          >
            Cloud Backup
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('features')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all shadow-2xs cursor-pointer shrink-0 flex items-center gap-1.5 ${
              activeTab === 'features'
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-gradient-to-r from-red-600/10 to-amber-500/10 text-red-600 dark:text-red-400 border-red-300 dark:border-red-800/80'
            }`}
          >
            <HiOutlineSparkles className="text-sm" />
            <span>App Features & Details (v2.0)</span>
          </button>
        </div>
      </div>
      )}

      <div className={isFamilyMember || activeTab === 'profile' ? 'max-w-2xl mx-auto w-full' : activeTab === 'features' ? 'hidden' : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full'}>
        {/* Left Column: Profile (and Owner-only Security, UPI & Trash Bin) */}
        <div className={isFamilyMember || activeTab === 'profile' ? 'space-y-6' : activeTab === 'backup' ? 'hidden' : 'lg:col-span-6 space-y-6'}>
          {/* 1. Profile Card */}
          <div id="profile-section" className={`${!isFamilyMember && activeTab !== 'profile' ? 'hidden' : ''} bg-pure-white border border-soft-gray rounded-2xl p-7 shadow-sm`}>
            <div className="flex items-center justify-between gap-2 mb-5">
              <h3 className="text-lg font-bold text-deep-navy m-0">
                {isFamilyMember ? 'Profile Information' : t('storeProfile')}
              </h3>
              {isFamilyMember && (
                <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                  {user?.familyRoleLabel || 'Family Member'} • {user?.storeName}
                </span>
              )}
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Profile Picture Section */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-gray uppercase tracking-wider mb-2">{t('profilePicture')}</label>
                <div className="flex items-center gap-6 p-4 bg-soft-white border border-soft-gray rounded-xl w-full flex-wrap sm:flex-nowrap">
                  {/* Avatar Preview */}
                  <div className="relative w-20 h-20 flex-shrink-0">
                    <div 
                      className="w-20 h-20 rounded-full bg-pure-white border-2 border-orange flex items-center justify-center overflow-hidden cursor-pointer shadow-sm hover:scale-105 transition-transform"
                      onClick={() => fileInputRef.current.click()}
                    >
                      {form.avatar ? (
                        <img src={form.avatar} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs text-slate-gray font-bold">Upload</span>
                      )}
                    </div>
                    {/* Plus badge */}
                    <div className="absolute bottom-0 right-0 bg-orange w-6 h-6 rounded-full flex items-center justify-center text-white border-2 border-pure-white cursor-pointer shadow pointer-events-none">
                      <HiPlus size={14} />
                    </div>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>

                  {/* Presets Selection */}
                  <div className="space-y-1.5 flex-1">
                    <span className="text-xs font-bold text-slate-gray mb-1.5 block">
                      {t('selectPresetOrUpload')}
                    </span>
                    <div className="flex gap-3 flex-wrap">
                      {presets.map((p, idx) => {
                        const isSelected = form.avatar === p.value;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setForm({ ...form, avatar: p.value })}
                            className={`w-11 h-11 rounded-full bg-pure-white border cursor-pointer flex items-center justify-center overflow-hidden p-0 transition-all ${
                              isSelected 
                                ? 'border-orange ring-2 ring-orange/20 scale-105' 
                                : 'border-soft-gray hover:border-slate-gray/30'
                            }`}
                          >
                            <img src={p.value} alt={p.label} className="w-full h-full object-cover" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-gray uppercase tracking-wider">{t('yourName')}</label>
                  <input className="w-full px-3 py-2 bg-pure-white border border-soft-gray rounded-xl text-sm focus:outline-none focus:border-orange transition-all" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                {!isFamilyMember && (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-gray uppercase tracking-wider">{t('storeName')}</label>
                    <input className="w-full px-3 py-2 bg-pure-white border border-soft-gray rounded-xl text-sm focus:outline-none focus:border-orange transition-all" value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} required />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-gray uppercase tracking-wider">{t('phoneNumber')}</label>
                  <input className="w-full px-3 py-2 bg-pure-white border border-soft-gray rounded-xl text-sm focus:outline-none focus:border-orange transition-all" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-gray uppercase tracking-wider">Profile ID</label>
                  <input
                    className="w-full px-3 py-2 bg-pure-white border border-soft-gray rounded-xl text-sm focus:outline-none focus:border-orange transition-all font-mono"
                    placeholder="e.g. EMP-01"
                    value={form.profileId}
                    onChange={(e) => setForm({ ...form, profileId: e.target.value })}
                  />
                </div>
              </div>

              <button className="inline-flex items-center justify-center px-5 py-2.5 bg-orange hover:bg-orange-hover text-white rounded-xl text-sm font-bold border-none cursor-pointer transition-colors shadow-sm hover:shadow disabled:opacity-50 mt-2" type="submit" disabled={saving}>
                {saving ? t('saving') : t('saveChanges')}
              </button>
            </form>
          </div>

          {!isFamilyMember && activeTab === 'security' && (
          <>
          {/* 2. App Security Card */}
          <div className="bg-pure-white border border-soft-gray rounded-2xl p-7 shadow-sm">
            <h3 className="text-lg font-bold text-deep-navy mb-5 mt-0">App Security</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center py-2.5 border-b border-soft-gray/40">
                <div className="text-left">
                  <h4 className="text-sm font-bold text-deep-navy m-0">Security PIN</h4>
                  <p className="text-xs text-slate-gray m-0 mt-0.5">Protect your register with a secure 4-digit PIN</p>
                </div>
                <button 
                  onClick={() => navigate('/security-setup')}
                  className="px-4 py-2 bg-light-cream border border-soft-gray hover:border-orange rounded-xl text-xs font-bold text-deep-navy hover:text-orange transition-colors cursor-pointer"
                >
                  Change PIN
                </button>
              </div>

              <div className="py-2.5">
                <div className="flex justify-between items-center">
                  <div className="text-left">
                    <h4 className="text-sm font-bold text-deep-navy m-0">Biometric Unlock</h4>
                    <p className="text-xs text-slate-gray m-0 mt-0.5">Use device fingerprint scanner or face camera to unlock</p>
                  </div>
                  <div className="flex items-center">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={user?.isBiometricEnabled || false} 
                        onChange={handleToggleBiometrics}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-soft-gray rounded-full peer peer-focus:ring-2 peer-focus:ring-orange/20 peer-checked:after:translate-x-full peer-checked:after:border-pure-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-pure-white after:border-soft-gray after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange"></div>
                    </label>
                  </div>
                </div>

                {user?.isBiometricEnabled && (
                  <div className="mt-3.5 space-y-2.5">
                    {/* 1. Fingerprint Method Card */}
                    <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-orange/10 flex items-center justify-center text-orange shrink-0">
                          <LucideFingerprint className="w-4.5 h-4.5" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-deep-navy dark:text-white block">Fingerprint Passkey</span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            {user.biometricCredentialId && !user.biometricCredentialId.startsWith('face-id-') 
                              ? 'Configured on this account' 
                              : 'Not registered yet'}
                            {!deviceSupportsBio && ' • Sensor unsupported on this device'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRegisterFingerprint}
                        disabled={!deviceSupportsBio}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 ${
                          deviceSupportsBio 
                            ? 'bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 text-deep-navy dark:text-white cursor-pointer' 
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                        }`}
                      >
                        <span>{user.biometricCredentialId && !user.biometricCredentialId.startsWith('face-id-') ? 'Update Fingerprint' : 'Register Fingerprint'}</span>
                      </button>
                    </div>

                    {/* 2. Face ID Method Card */}
                    <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
                          <LucideScan className="w-4.5 h-4.5" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-deep-navy dark:text-white block">Face ID Camera</span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            {user.biometricFaceTemplate || user.biometricCredentialId?.startsWith('face-id-') 
                              ? 'Face profile configured' 
                              : 'Not registered yet'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRegisterStep('scanning_face');
                          setShowRegisterModal(true);
                          startRegisterCameraScan();
                        }}
                        className="px-3 py-1.5 bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 text-deep-navy dark:text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                      >
                        <span>{user.biometricFaceTemplate || user.biometricCredentialId?.startsWith('face-id-') ? 'Update Face ID' : 'Register Face ID'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3. UPI Payment Settings Card */}
          <div className="bg-pure-white border border-soft-gray rounded-2xl p-7 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-soft-gray/50 mb-5">
              <h3 className="text-lg font-bold text-deep-navy m-0 flex items-center gap-2">
                <FaQrcode className="text-orange" size={20} />
                <span>UPI Payment Settings</span>
              </h3>
              {isUpiUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setIsUpiUnlocked(false);
                    setUpiView('lock');
                  }}
                  className="text-xs font-bold text-slate-gray hover:text-orange transition-colors cursor-pointer border-none bg-none flex items-center gap-1"
                >
                  <LucideLock size={14} /> Lock Settings
                </button>
              )}
            </div>
            {renderUpiSettingsContent()}
          </div>

          {/* 4. Delete Protection (Trash Bin) Card */}
          <div className="bg-pure-white border border-soft-gray rounded-2xl p-7 shadow-sm">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold text-deep-navy m-0">Trash Bin (Delete Protection)</h3>
              <span className="bg-orange/10 text-orange text-xs font-bold px-2.5 py-1 rounded-full">
                30 Days Recovery
              </span>
            </div>
            <p className="text-xs text-slate-gray m-0 mb-4 leading-relaxed">
              Customers you delete are kept here for 30 days. Restoring them recovers their balance and full transaction ledger.
            </p>

            {loadingTrash ? (
              <div className="flex justify-center py-4">
                <div className="w-6 h-6 border-2 border-orange border-t-transparent rounded-full animate-spin" />
              </div>
            ) : trashedCustomers.length === 0 ? (
              <div className="text-center py-6 bg-soft-white border border-dashed border-soft-gray/60 rounded-xl">
                <span className="text-xs text-slate-gray">Trash bin is empty</span>
              </div>
            ) : (
              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                {trashedCustomers.map((customer) => {
                  const deletedDate = new Date(customer.deletedAt);
                  const expiryDate = new Date(deletedDate.getTime() + 30 * 24 * 60 * 60 * 1000);
                  const diffTime = expiryDate - Date.now();
                  const daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

                  return (
                    <div key={customer._id} className="flex justify-between items-center p-3.5 bg-soft-white/60 border border-soft-gray/50 rounded-xl hover:bg-soft-white transition-colors">
                      <div className="text-left">
                        <span className="text-sm font-bold text-deep-navy block">{customer.name}</span>
                        <span className="text-[11px] text-slate-gray block mt-0.5">
                          Balance: <strong className={customer.balance >= 0 ? "text-green-600 dark:text-green-400" : "text-red-500"}>₹{Math.abs(customer.balance)}</strong>
                        </span>
                        <span className="text-[10px] text-orange block mt-1 font-semibold flex items-center gap-1">
                          <FiClock className="w-3 h-3 text-orange" /> {daysRemaining} days left before permanent deletion
                        </span>
                      </div>
                      <button
                        onClick={() => handleRestoreCustomer(customer._id)}
                        className="px-3 py-1.5 bg-orange/10 hover:bg-orange text-orange hover:text-white rounded-lg text-xs font-bold border border-orange/20 transition-all cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </>
          )}
        </div>

        {/* Right Column: Data Backup, Login Activity & Emergency Lock (Primary Owner Only) */}
        {!isFamilyMember && activeTab === 'backup' && (
        <div className="lg:col-span-6 space-y-6">
          {/* 5. Data Backup & Restore Card */}
          <div className="bg-pure-white border border-soft-gray rounded-2xl p-7 shadow-sm">
            <h3 className="text-lg font-bold text-deep-navy mb-2 mt-0">Data Backup & Restore</h3>
            <p className="text-xs text-slate-gray m-0 mb-6 leading-relaxed">
              Securely back up your entire data to servers or restore from a previously saved copy. A confirmation email is sent for every backup and restoration.
            </p>
            <div className="p-5 bg-emerald-50/40 dark:bg-emerald-950/10 border border-emerald-100 dark:border-emerald-900/40 rounded-2xl mb-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="text-left">
                  <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                    <FiCloud className="w-3.5 h-3.5" /> Secure Cloud Backup
                  </span>
                  <h4 className="text-sm font-bold text-deep-navy m-0">1-Click Cloud Backup & Restore</h4>
                  <p className="text-[11px] text-slate-gray mt-1 mb-3 leading-relaxed">
                    Save your ledger & cashbook directly to your secure account cloud. Restores instantly without choosing any local files.
                  </p>

                  {loadingCloudBackup ? (
                    <div className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                      <span className="text-[11px] text-slate-gray">Checking cloud status...</span>
                    </div>
                  ) : cloudBackupInfo ? (
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600" /> Last cloud backup: {new Date(cloudBackupInfo.updatedAt).toLocaleString()}
                      </span>
                      <span className="text-[10px] text-slate-gray block">
                        Includes: <strong>{cloudBackupInfo.customersCount}</strong> customers • <strong>{cloudBackupInfo.transactionsCount}</strong> ledger transactions • <strong>{cloudBackupInfo.cashbookCount}</strong> cashbook entries
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-orange font-bold flex items-center gap-1.5">
                      <FiAlertTriangle className="w-3.5 h-3.5 text-orange" /> No cloud backup found. Back up your data to the cloud to prevent loss.
                    </span>
                  )}
                </div>

                <div className="flex flex-row md:flex-col gap-2.5 min-w-[180px]">
                  <button
                    type="button"
                    disabled={backingUpCloud}
                    onClick={handleCreateCloudBackup}
                    className="flex-1 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold border-none transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {backingUpCloud ? (
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <><FiCloud className="w-3.5 h-3.5" /> Backup to Cloud</>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={restoringCloud || !cloudBackupInfo}
                    onClick={handleRestoreCloudBackup}
                    className={`flex-1 py-2 px-4 text-white rounded-xl text-xs font-bold border-none transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      !cloudBackupInfo 
                        ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed opacity-50' 
                        : 'bg-orange hover:bg-orange-hover'
                    }`}
                  >
                    {restoringCloud ? (
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <><FiRefreshCw className="w-3.5 h-3.5" /> Restore from Cloud</>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-soft-gray"></div>
              <span className="flex-shrink mx-4 text-[10px] text-slate-gray font-bold uppercase tracking-wider">Or Backup Locally</span>
              <div className="flex-grow border-t border-soft-gray"></div>
            </div>

            {/* Local Storage Backup Block */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <div className="p-4 bg-soft-white border border-soft-gray rounded-xl flex flex-col justify-between">
                <div className="text-left">
                  <h4 className="text-xs font-bold text-deep-navy flex items-center gap-1.5 m-0">
                    <FiDownload className="w-3.5 h-3.5 text-slate-gray" /> Download Local File
                  </h4>
                  <p className="text-[10px] text-slate-gray mt-1 mb-4 leading-relaxed">
                    Downloads a JSON file containing all ledger & cashbook records.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={backingUp}
                  onClick={handleCreateBackup}
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-deep-navy dark:text-white rounded-xl text-xs font-bold border border-soft-gray transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {backingUp ? (
                    <span className="w-3.5 h-3.5 border-2 border-deep-navy border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>Download JSON</>
                  )}
                </button>
              </div>

              <div className="p-4 bg-soft-white border border-soft-gray rounded-xl flex flex-col justify-between">
                <div className="text-left">
                  <h4 className="text-xs font-bold text-deep-navy flex items-center gap-1.5 m-0">
                    <FiUpload className="w-3.5 h-3.5 text-slate-gray" /> Upload Local File
                  </h4>
                  <p className="text-[10px] text-slate-gray mt-1 mb-4 leading-relaxed">
                    Upload a previously downloaded backup JSON file to restore data.
                  </p>
                </div>
                <label className="relative w-full py-2 bg-light-cream border border-soft-gray hover:border-orange text-deep-navy hover:text-orange rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 text-center">
                  {restoring ? (
                    <span className="w-3.5 h-3.5 border-2 border-orange border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>Upload JSON File</>
                  )}
                  <input
                    type="file"
                    accept=".json"
                    disabled={restoring}
                    onChange={handleRestoreBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* 6. Login Activity History Card */}
          <div className="bg-pure-white border border-soft-gray rounded-2xl p-7 shadow-sm">
            <h3 className="text-lg font-bold text-deep-navy mb-5 mt-0">Login Activity History</h3>
            <p className="text-xs text-slate-gray m-0 mb-4 leading-relaxed">
              Monitor active devices and IP locations that logged into your store. Suspicious attempts trigger security alerts.
            </p>

            {loadingActivities ? (
              <div className="flex justify-center py-4">
                <div className="w-6 h-6 border-2 border-orange border-t-transparent rounded-full animate-spin" />
              </div>
            ) : loginActivities.length === 0 ? (
              <div className="text-center py-6 bg-soft-white border border-soft-gray rounded-xl">
                <span className="text-xs text-slate-gray">No login activity records found</span>
              </div>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {loginActivities.map((activity, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => {
                      setSelectedActivity({ ...activity, isCurrent: idx === 0 });
                      setShowActivityModal(true);
                    }}
                    className="p-3.5 bg-soft-white/60 hover:bg-soft-white border border-soft-gray/50 hover:border-orange/30 rounded-xl flex justify-between items-start text-left cursor-pointer transition-all hover:scale-[1.01] active:scale-[0.99] group"
                  >
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-deep-navy group-hover:text-orange block flex items-center gap-1.5 transition-colors">
                        <FiSmartphone className="w-3.5 h-3.5 text-slate-gray group-hover:text-orange transition-colors" /> {activity.deviceName} ({activity.browser})
                        {idx === 0 && (
                          <span className="bg-green-100 text-green-700 text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                            Current
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-gray block flex items-center gap-1">
                        <FiMapPin className="w-3 h-3 text-slate-gray/80" /> IP: {activity.ipAddress} • {activity.location}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[10px] text-slate-gray font-medium">
                        {new Date(activity.loginTime).toLocaleString()}
                      </span>
                      <span className="text-[9px] text-orange opacity-0 group-hover:opacity-100 transition-opacity font-bold uppercase tracking-wider">
                        Manage Options &rarr;
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 7. Emergency Account Lock Card */}
          <div className="bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl p-7 shadow-sm">
            <h3 className="text-lg font-bold text-red-600 dark:text-red-400 mb-2 mt-0">Emergency Account Lock</h3>
            <p className="text-xs text-red-600/80 dark:text-red-400/80 m-0 mb-5 leading-relaxed">
              If you suspect unauthorized access, click the button below. This will log out all other active sessions, reset/lock your password, and send a security notification email. You will need to reset your password to log back in.
            </p>
            <button
              type="button"
              disabled={locking}
              onClick={handleEmergencyLock}
              className="w-full sm:w-auto px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-bold border-none cursor-pointer transition-colors shadow-sm flex items-center justify-center gap-2"
            >
              {locking ? (
                <span className="w-4 h-4 border-2 border-pure-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <><FiAlertOctagon className="w-4 h-4" /> Activate Emergency Lock</>
              )}
            </button>
          </div>
        </div>
        )}
      </div>

      {/* 8. App Version & Features Information (Placed inside Settings at last) */}
      {!isFamilyMember && (
      <div id="app-features-details" className={`${!isFamilyMember && activeTab !== 'features' ? 'hidden' : ''} relative mt-6 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-6 sm:p-9 shadow-md shadow-slate-200/40 dark:shadow-black/20`}>
        {/* Subtle decorative accent line on top */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-red-600 via-rose-500 to-amber-500" />
        
        {/* Ambient background glow effects */}
        <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 bg-rose-500/5 dark:bg-rose-500/10 rounded-full blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 bg-amber-500/5 dark:bg-amber-500/10 rounded-full blur-3xl" />

        {/* Header section */}
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-50 to-red-100/70 dark:from-rose-950/40 dark:to-red-900/20 border border-rose-200/80 dark:border-rose-800/60 flex items-center justify-center p-2.5 shadow-xs shrink-0">
              <Logo />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-lg sm:text-xl font-bold text-deep-navy dark:text-white leading-tight font-outfit m-0">
                  AI Digital Khata
                </h3>
                <span className="text-[11px] bg-gradient-to-r from-red-600 to-rose-600 text-white font-extrabold px-2.5 py-0.5 rounded-full shadow-xs tracking-wide">
                  v2.0
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className="text-[11px] bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1.5 shadow-2xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  v2.0.4 (Latest)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  • Secure & Reliable Digital Ledger
                </span>
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 self-start sm:self-center px-3.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
            <HiOutlineShieldCheck className="text-emerald-500 text-base shrink-0" />
            <span>AI Enabled</span>
          </div>
        </div>

        {/* App Description & Highlight Tags */}
        <div className="relative mt-5 mb-7">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-normal m-0 max-w-4xl">
            AI Digital Khata v2.0 is an intelligent digital ledger designed for Indian small business owners and shopkeepers to manage customer balances, track cashbook transactions, and secure business records with zero data loss.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-3.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
              <HiOutlineShieldCheck className="text-emerald-500 text-sm" /> 
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
              <HiOutlineDatabase className="text-blue-500 text-sm" /> Cloud Sync
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
              <HiOutlineSparkles className="text-purple-500 text-sm" /> AI Enabled
            </span>
          </div>
        </div>

        {/* Included Features Grid */}
        <div className="relative">
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Included Features in v2.0
            </span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {versionFeatures.map((feat, idx) => (
              <div 
                key={idx} 
                className={`group relative bg-slate-50/70 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl p-4 sm:p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-md hover:shadow-slate-200/50 dark:hover:shadow-black/30 ${feat.hoverBorder} flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform duration-200 ${feat.iconBg}`}>
                      {feat.icon}
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${feat.tagClass} uppercase tracking-wider`}>
                      {feat.tag}
                    </span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-deep-navy dark:text-white font-outfit m-0 leading-tight group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                    {feat.title}
                  </h4>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-2 mb-0 leading-relaxed font-normal">
                    {feat.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer info */}
        <div className="relative mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>© 2026 AI Digital Khata. All rights reserved.</span>
          </div>
          <span className="font-mono font-medium text-slate-600 dark:text-slate-300">
            Version: 2.0.4 • Build: Stable Production (Vercel Edge)
          </span>
        </div>
      </div>
      )}

      {/* Real-time Biometric Registration Wizard Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white border border-slate-100 p-8 rounded-3xl shadow-2xl flex flex-col items-center max-w-sm w-full mx-4 text-center animate-in zoom-in-95 duration-200 relative overflow-hidden">
            
            {registerStep === 'choice' && (
              <>
                <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-[#DC2626] mb-4 border border-red-100/50">
                  <Shield className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 font-outfit">Enable Secure Unlock</h2>
                <p className="text-xs text-slate-500 mt-2 mb-6">Choose a biometric method to set up secure unlock for AI Digital Khata.</p>

                <div className="w-full space-y-3">
                  <button
                    onClick={startRegisterCameraScan}
                    className="w-full py-3.5 px-5 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm rounded-2xl flex items-center justify-between transition-all duration-200 shadow-md shadow-red-600/10 hover:shadow-lg hover:shadow-red-600/20 active:scale-[0.99] cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <LucideScan className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
                      <span>Register Face ID</span>
                    </div>
                  </button>

                  <button
                    onClick={handleRegisterFingerprint}
                    disabled={!deviceSupportsBio}
                    className={`w-full py-3.5 px-5 font-semibold text-sm rounded-2xl flex items-center justify-between border transition-all duration-200 active:scale-[0.99] cursor-pointer group ${
                      deviceSupportsBio 
                        ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300' 
                        : 'bg-slate-50 border-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <LucideFingerprint className={`w-5 h-5 ${deviceSupportsBio ? 'text-[#DC2626] group-hover:scale-110' : 'text-slate-300'} transition-all`} />
                      <span>Register Fingerprint</span>
                    </div>
                    {!deviceSupportsBio && <span className="text-[10px] bg-slate-100 text-slate-400 px-2 py-0.5 rounded-md">Unsupported</span>}
                  </button>

                  <button
                    onClick={() => {
                      cancelRegisterScan();
                      setShowRegisterModal(false);
                    }}
                    className="w-full py-3 bg-transparent text-slate-400 hover:text-slate-600 font-semibold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    Cancel Setup
                  </button>
                </div>
              </>
            )}

            {registerStep === 'scanning_face' && (
              <>
                <div className="relative w-40 h-40 rounded-full overflow-hidden border-4 border-[#DC2626] bg-black flex items-center justify-center shadow-lg mb-6">
                  {/* Real camera video preview */}
                  <video 
                    ref={videoRef} 
                    autoPlay 
                    playsInline 
                    muted 
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#DC2626]/5 to-transparent animate-pulse" />
                  
                  {/* Concentric targets */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="absolute w-28 h-28 rounded-full border border-dashed border-[#DC2626]/40 animate-[spin_20s_linear_infinite]" />
                    <div className="absolute w-32 h-32 rounded-full border border-dashed border-[#DC2626]/20 animate-[spin_30s_linear_infinite_reverse]" />
                  </div>
                  
                  {/* Sliding scanning line */}
                  {faceScanStatus.indexOf('No Face') === -1 && (
                    <div className="absolute left-0 right-0 h-0.5 bg-[#DC2626] shadow-md shadow-red-600/80 animate-scan-line" />
                  )}
                </div>

                <div className="px-4 py-1.5 rounded-full bg-red-50 text-[#DC2626] text-[10px] font-bold uppercase tracking-wider mb-3">
                  Capture Angle: {activeFaceAngle}
                </div>

                <h3 className="text-lg font-bold text-slate-900 font-outfit">
                  {activeFaceAngle === 'front' && 'Position Front Angle'}
                  {activeFaceAngle === 'left' && 'Slowly Look Left'}
                  {activeFaceAngle === 'right' && 'Slowly Look Right'}
                </h3>

                <p className="text-xs text-slate-500 mt-2 mb-6 min-h-[32px] max-w-[280px]">
                  {faceScanStatus}
                </p>

                {/* Progress bar */}
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mb-6">
                  <div 
                    className="bg-[#DC2626] h-full transition-all duration-150" 
                    style={{ width: `${registrationProgress}%` }}
                  />
                </div>

                <button
                  onClick={() => {
                    cancelRegisterScan();
                    setRegisterStep('choice');
                  }}
                  className="w-full py-2.5 bg-transparent border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-xl cursor-pointer transition-colors"
                >
                  Back to Methods
                </button>
              </>
            )}

            {registerStep === 'success' && (
              <>
                <div className="relative w-20 h-20 rounded-full flex items-center justify-center bg-green-50 text-green-500 animate-success-circle border border-green-500/20 mb-6">
                  <svg className="w-10 h-10 text-green-500 animate-draw-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>

                <h2 className="text-xl font-bold text-slate-900 font-outfit">Setup Successful</h2>
                <p className="text-xs text-slate-500 mt-2 mb-6 leading-relaxed">
                  Your secure biometrics have been registered and stored as encrypted signatures in your profile. You can now use them to unlock your account.
                </p>

                <button
                  onClick={() => setShowRegisterModal(false)}
                  className="w-full py-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm rounded-2xl shadow-md transition-all cursor-pointer"
                >
                  Done
                </button>
              </>
            )}

          </div>
        </div>
      )}


      {/* Simulated Biometric Lock Verification Modal */}
      {showUnlockSimulateModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white border border-slate-100 p-8 rounded-3xl shadow-2xl flex flex-col items-center max-w-sm w-full mx-4 text-center animate-in zoom-in-95 duration-200">
            {/* Top Shield Icon Badge (visible when not scanning/success) */}
            {!simulating && !unlockSuccess && (
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-[#DC2626] mb-4 border border-red-100/50">
                <Shield className="w-5 h-5" />
              </div>
            )}

            {unlockSuccess ? (
              /* Success View */
              <>
                <div className="relative w-20 h-20 rounded-full flex items-center justify-center bg-green-50 text-green-500 animate-success-circle border border-green-500/20 mb-4">
                  <svg className="w-10 h-10 text-green-500 animate-draw-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
                <h2 className="text-lg font-bold text-slate-900 font-outfit">{biometricType === 'face' ? 'Face ID Verified!' : 'Fingerprint Verified!'}</h2>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  Access Granted • Unlocked Successfully!
                </p>
                <div className="w-full mt-6 text-green-600 font-semibold text-sm py-2 flex items-center justify-center gap-2 animate-bounce">
                  <span>Unlocking...</span>
                </div>
              </>
            ) : simulating ? (
              /* Simulated Verification Scan View */
              <>
                {/* Visual Scanner */}
                {user?.biometricCredentialId?.startsWith('face-id-') || Boolean(user?.biometricFaceTemplate) ? (
                  /* Face ID Scanner Video view */
                  <div className="relative w-32 h-32 rounded-full overflow-hidden border-4 border-[#DC2626] bg-black flex items-center justify-center shadow-lg mb-6">
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      playsInline 
                      muted 
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    <FaceBiometricGrid />
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#DC2626]/10 to-transparent animate-pulse" />
                    <div className="absolute left-0 right-0 h-0.5 bg-[#DC2626] shadow-md shadow-red-600/80 animate-scan-line" />
                  </div>
                ) : (
                  /* Fingerprint Ripple view */
                  <div className="relative w-24 h-24 mb-6 flex items-center justify-center">
                    {/* Concentric ripples */}
                    <div className="absolute inset-0 rounded-full bg-red-100/50 border border-red-200/50 animate-ripple" style={{ animationDelay: '0s' }} />
                    <div className="absolute inset-0 rounded-full bg-red-100/50 border border-red-200/50 animate-ripple" style={{ animationDelay: '0.6s' }} />
                    <div className="absolute inset-0 rounded-full bg-red-100/50 border border-red-200/50 animate-ripple" style={{ animationDelay: '1.2s' }} />
                    
                    <div className="relative w-16 h-16 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-[#DC2626] shadow-sm">
                      <LucideFingerprint className="w-8 h-8" />
                    </div>
                  </div>
                )}
                
                <h2 className="text-lg font-bold text-slate-900 font-outfit">
                  {user?.biometricCredentialId?.startsWith('face-id-') || Boolean(user?.biometricFaceTemplate) ? 'Scanning Face ID' : 'Verifying Fingerprint'}
                </h2>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  {user?.biometricCredentialId?.startsWith('face-id-') || Boolean(user?.biometricFaceTemplate)
                    ? 'Please position your face in the camera frame.' 
                    : 'Place your finger on the device fingerprint reader.'}
                </p>

                <div className="w-full mt-6 space-y-2">
                  <div className="flex justify-center items-center py-2">
                    <div className="w-6 h-6 border-2 border-[#DC2626] border-t-transparent rounded-full animate-spin" />
                  </div>
                  <button
                    onClick={handleCloseUnlockModal}
                    className="w-full py-2 bg-transparent text-slate-400 hover:text-slate-600 font-semibold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    Cancel Scan
                  </button>
                </div>
              </>
            ) : (
              /* Menu: Unlock Methods Selection View */
              <>
                <h2 className="text-lg font-bold text-slate-900 font-outfit">Unlock Your Account</h2>
                <p className="text-xs text-slate-500 mt-1.5 mb-6">Choose a secure way to continue.</p>

                <div className="w-full space-y-3">
                  {/* Face ID Button - visible only if supported/setup */}
                  {user?.isBiometricEnabled && (user?.biometricCredentialId?.startsWith('face-id-') || Boolean(user?.biometricFaceTemplate)) && (
                    <button
                      onClick={startUnlockSimulation}
                      className="w-full py-3.5 px-5 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm rounded-2xl flex items-center justify-between transition-all duration-200 shadow-md shadow-red-600/10 hover:shadow-lg hover:shadow-red-600/20 active:scale-[0.99] cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <LucideScan className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
                        <span>Continue with Face ID</span>
                      </div>
                    </button>
                  )}

                  {/* Fingerprint Button - visible only if supported/setup */}
                  {user?.isBiometricEnabled && !user?.biometricCredentialId?.startsWith('face-id-') && (
                    <button
                      onClick={startUnlockSimulation}
                      className="w-full py-3.5 px-5 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm rounded-2xl flex items-center justify-between transition-all duration-200 shadow-md shadow-red-600/10 hover:shadow-lg hover:shadow-red-600/20 active:scale-[0.99] cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <LucideFingerprint className="w-5 h-5 text-white group-hover:scale-110 transition-transform" />
                        <span>Use Fingerprint</span>
                      </div>
                    </button>
                  )}

                  {/* Cancel Button */}
                  <button
                    onClick={handleCloseUnlockModal}
                    className="w-full py-3.5 px-5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-sm rounded-2xl flex items-center justify-between transition-all duration-200 hover:border-slate-300 active:scale-[0.99] cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <LucideLock className="w-5 h-5 text-slate-400 group-hover:text-slate-600 transition-colors" />
                      <span>Cancel</span>
                    </div>
                  </button>
                </div>

                {/* Footer Protected Message */}
                <div className="flex items-center gap-1.5 mt-6 text-slate-400">
                  <Shield className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-[11px] font-medium tracking-wide">Your data is protected and encrypted</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile UPI Bottom Sheet Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:hidden">
          {/* Backdrop */}
          <div 
            onClick={() => setMobileDrawerOpen(false)}
            className="absolute inset-0 bg-deep-navy/40 backdrop-blur-xs animate-in fade-in duration-200" 
          />
          {/* Drawer Panel */}
          <div className="relative w-full max-h-[85vh] bg-pure-white rounded-t-[32px] border-t border-soft-gray p-6 shadow-2xl overflow-y-auto z-10 animate-in slide-in-from-bottom duration-300 flex flex-col font-sans text-deep-navy">
            {/* Swiper handle */}
            <div className="w-12 h-1.5 bg-soft-gray rounded-full mx-auto mb-5 shrink-0" onClick={() => setMobileDrawerOpen(false)} />
            
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-soft-gray/50 mb-5 shrink-0">
              <h3 className="text-base font-bold text-deep-navy m-0 flex items-center gap-2">
                <FaQrcode className="text-orange" size={18} />
                <span>UPI Payment Settings</span>
              </h3>
              <button
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1 hover:bg-soft-gray/20 rounded-lg cursor-pointer transition-colors border-none bg-none text-slate-gray"
              >
                <HiOutlineX size={18} />
              </button>
            </div>

            {/* Inner Content */}
            <div className="flex-1 overflow-y-auto pb-4">
              {renderUpiSettingsContent()}
            </div>
          </div>
        </div>
      )}

      {/* Custom Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-deep-navy/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-pure-white border border-soft-gray p-7 rounded-2xl shadow-2xl max-w-md w-full mx-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-start gap-4">
              <div className={`p-3 rounded-full flex-shrink-0 ${confirmModal.isDanger ? 'bg-red-50 text-red-600 dark:bg-red-950/20 dark:text-red-400' : 'bg-orange/10 text-orange'}`}>
                {confirmModal.isDanger ? (
                  <FiAlertOctagon className="w-6 h-6 animate-pulse" />
                ) : (
                  <FiAlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div className="text-left flex-1">
                <h3 className="text-base font-bold text-deep-navy m-0 font-outfit uppercase tracking-wide">
                  {confirmModal.title}
                </h3>
                <p className="text-xs text-slate-gray mt-2.5 mb-0 leading-relaxed font-medium">
                  {confirmModal.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="px-4.5 py-2 bg-soft-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-deep-navy dark:text-white rounded-xl text-xs font-bold border border-soft-gray transition-colors cursor-pointer"
              >
                {confirmModal.cancelText}
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className={`px-4.5 py-2 text-white rounded-xl text-xs font-bold border-none transition-colors cursor-pointer shadow-sm ${
                  confirmModal.isDanger ? 'bg-red-600 hover:bg-red-700' : 'bg-orange hover:bg-orange-hover'
                }`}
              >
                {confirmModal.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Device Login Session Options Modal */}
      {showActivityModal && selectedActivity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white border border-slate-100 p-7 rounded-3xl shadow-2xl flex flex-col items-center max-w-sm w-full mx-4 text-center animate-in zoom-in-95 duration-200 relative overflow-hidden">
            <button 
              onClick={() => setShowActivityModal(false)}
              className="absolute top-4 right-4 bg-transparent border-none text-slate-400 hover:text-slate-600 cursor-pointer p-1 rounded-full hover:bg-slate-100 transition-colors"
            >
              <HiOutlineX size={18} />
            </button>

            <div className="w-12 h-12 rounded-full bg-orange/10 flex items-center justify-center text-orange mb-4 border border-orange/10">
              <FiSmartphone className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-deep-navy font-outfit m-0">
              {selectedActivity.deviceName}
            </h3>
            <p className="text-xs text-slate-gray m-0 mt-1">
              {selectedActivity.browser} • IP: {selectedActivity.ipAddress}
            </p>
            <p className="text-[10px] text-slate-gray/70 mt-0.5">
              Logged in: {new Date(selectedActivity.loginTime).toLocaleString()}
            </p>

            {selectedActivity.isCurrent && (
              <span className="mt-3 bg-green-100 text-green-700 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                This is your current device
              </span>
            )}

            <div className="w-full space-y-2.5 mt-6">
              <button
                type="button"
                disabled={processingActivity}
                onClick={handleRemoveDevice}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-deep-navy font-bold text-xs rounded-xl border border-soft-gray cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                {processingActivity ? (
                  <span className="w-4 h-4 border-2 border-deep-navy border-t-transparent rounded-full animate-spin" />
                ) : (
                  'Remove Device Session'
                )}
              </button>

              <button
                type="button"
                disabled={processingActivity}
                onClick={handleBlockDevice}
                className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl border-none cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                {processingActivity ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  'Block Device'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SettingsPage;
