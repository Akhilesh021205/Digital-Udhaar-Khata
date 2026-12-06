import { useState, useEffect, useRef } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import API from '../api/axios';
import { 
  FaCheckCircle, 
  FaTimesCircle, 
  FaArrowLeft, 
  FaCheck, 
  FaDownload, 
  FaPrint, 
  FaShieldAlt,
  FaCamera,
  FaUpload,
  FaQrcode,
  FaUniversity,
  FaRegCopy,
  FaMobileAlt
} from 'react-icons/fa';
import { toast } from 'react-toastify';

export default function PaymentCheckoutPage() {
  const { customerId, token } = useParams();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);

  // The identifier can be in route params (:customerId / :token) or in query (?token=...)
  const paymentToken = token || queryParams.get('token') || customerId;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [verifyingStatusMsg, setVerifyingStatusMsg] = useState('Confirming payment & updating ledger...');
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [isPaid, setIsPaid] = useState(false);

  // Amount & partial payment states
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMode, setPaymentMode] = useState('full'); // 'full' | 'partial'

  // Receipt & verification details
  const [receiptNo, setReceiptNo] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentTime, setPaymentTime] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [selectedPayMethod, setSelectedPayMethod] = useState('upi'); // 'upi' | 'bank_transfer'
  const [completedMethod, setCompletedMethod] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [copiedField, setCopiedField] = useState('');

  // Screenshot proof upload state
  const [screenshotUploading, setScreenshotUploading] = useState(false);
  const [uploadedScreenshot, setUploadedScreenshot] = useState('');
  const fileInputRef = useRef(null);

  // Digital Dispute Resolution states
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputesList, setDisputesList] = useState([]);
  const [disputeForm, setDisputeForm] = useState({
    reason: 'incorrect_amount',
    amount: '',
    description: '',
    evidenceUrl: '',
  });
  const [submittingDispute, setSubmittingDispute] = useState(false);

  useEffect(() => {
    if (!paymentToken) return;
    API.get(`/disputes/public/${paymentToken}`)
      .then((res) => {
        if (res.data?.success) setDisputesList(res.data.data || []);
      })
      .catch(() => {});
  }, [paymentToken]);

  const handleDisputeEvidence = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setDisputeForm((prev) => ({ ...prev, evidenceUrl: reader.result }));
    reader.readAsDataURL(file);
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeForm.description.trim()) {
      toast.error('Please describe the issue with this entry.');
      return;
    }
    setSubmittingDispute(true);
    try {
      const res = await API.post(`/disputes/public/${paymentToken}`, {
        reason: disputeForm.reason,
        amount: disputeForm.amount ? parseFloat(disputeForm.amount) : data?.balance || 0,
        description: disputeForm.description.trim(),
        evidenceUrl: disputeForm.evidenceUrl,
      });
      if (res.data?.success) {
        toast.success('Dispute submitted! Shopkeeper will review your records.');
        setDisputesList((prev) => [res.data.data, ...prev]);
        setShowDisputeModal(false);
        setDisputeForm({ reason: 'incorrect_amount', amount: '', description: '', evidenceUrl: '' });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit dispute.');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleScreenshotUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (PNG, JPG, JPEG, WEBP).');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast.error('Image size must be less than 8MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Image = reader.result;
      setScreenshotUploading(true);
      try {
        let res;
        if (isPaid || (data && data.balance <= 0)) {
          res = await API.post(`/reminders/checkout/${paymentToken}/upload-screenshot`, {
            paymentScreenshot: base64Image,
            transactionId: transactionId || data?.lastPayment?.transactionId || '',
            paymentId: paymentId || '',
          });
        } else {
          const currentAmount = paymentMode === 'full' 
            ? (data?.balance || 0) 
            : (parseFloat(amountPaid) || data?.balance || 0);
          res = await API.post(`/reminders/checkout/${paymentToken}/confirm-payment`, {
            paymentScreenshot: base64Image,
            amount: currentAmount,
            paymentMethod: selectedPayMethod,
            utr: 'AUTO',
          });
        }

        if (res.data?.success) {
          setUploadedScreenshot(base64Image);
          setIsPaid(true);
          if (res.data?.data?.transactionId) {
            setTransactionId(res.data.data.transactionId);
          }
          toast.success('Payment screenshot saved! Added to Transaction History & Khata AI sent your bill.');
          try {
            const refreshed = await API.get(`/reminders/checkout/${paymentToken}`);
            if (refreshed.data?.success) {
              setData(refreshed.data.data);
            }
          } catch {}
        } else {
          toast.error(res.data?.message || 'Failed to upload screenshot.');
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Error uploading screenshot. Please try again.');
      } finally {
        setScreenshotUploading(false);
        if (e.target) e.target.value = '';
      }
    };
    reader.onerror = () => {
      toast.error('Failed to read image file.');
    };
    reader.readAsDataURL(file);
  };

  const copyText = async (field, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(''), 2000);
      toast.success('Copied to clipboard!');
    } catch {
      toast.error('Failed to copy');
    }
  };

  const handleConfirmWithUtr = async (e) => {
    e?.preventDefault();
    if (!data) return;

    const outstandingBalance = parseFloat(data.balance || 0);
    if (outstandingBalance <= 0) {
      toast.info('Your outstanding balance is already ₹0.00.');
      return;
    }

    const payVal = paymentMode === 'full' ? outstandingBalance : parseFloat(amountPaid);
    if (isNaN(payVal) || payVal <= 0) {
      toast.error('Please enter a valid payment amount greater than ₹0.');
      return;
    }
    if (payVal > outstandingBalance) {
      toast.error(`Payment amount cannot exceed outstanding balance of ₹${outstandingBalance.toFixed(2)}.`);
      return;
    }

    const cleanUtr = utrInput.trim();
    if (!cleanUtr || cleanUtr.length < 8 || cleanUtr.length > 22 || !/^[a-zA-Z0-9]+$/.test(cleanUtr)) {
      toast.error('Enter a valid 8–22 character UPI UTR / Bank Reference number, or upload your payment screenshot.');
      return;
    }

    setSubmitting(true);
    setVerifyingPayment(true);
    setVerifyingStatusMsg('Recording payment, updating ledger & emailing Khata AI PDF receipt...');
    try {
      const res = await API.post(`/reminders/checkout/${paymentToken}/confirm-payment`, {
        utr: cleanUtr,
        amount: payVal,
        paymentMethod: selectedPayMethod,
      });

      if (res.data?.success) {
        toast.success('Payment verified! Saved to Transaction History & Khata AI PDF bill sent.');
        setIsPaid(true);
        const lp = res.data.data?.lastPayment;
        const dateObj = lp?.date ? new Date(lp.date) : new Date();
        if (res.data.data?.transactionId) setTransactionId(res.data.data.transactionId);
        setCompletedMethod(lp?.paymentMethod || selectedPayMethod);
        setPaymentId(lp?.utr || cleanUtr);
        setAmountPaid((lp?.amount || payVal).toString());
        setReceiptNo(`RCP-${dateObj.getFullYear()}${(dateObj.getMonth() + 1).toString().padStart(2, '0')}${dateObj.getDate().toString().padStart(2, '0')}-${String(paymentToken).slice(-4).toUpperCase()}`);
        setPaymentDate(dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }));
        setPaymentTime(dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }));

        try {
          const refreshed = await API.get(`/reminders/checkout/${paymentToken}`);
          if (refreshed.data?.success) {
            setData(refreshed.data.data);
          }
        } catch {}
      } else {
        toast.error(res.data?.message || 'Could not confirm payment.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to confirm payment.');
    } finally {
      setVerifyingPayment(false);
      setSubmitting(false);
    }
  };

  // Fetch store checkout info on mount
  useEffect(() => {
    if (!paymentToken) {
      setError('Invalid payment checkout link. No payment token found.');
      setLoading(false);
      return;
    }

    let isMounted = true;

    const fetchCheckoutInfo = async () => {
      try {
        const response = await API.get(`/reminders/checkout/${paymentToken}`);
        if (response.data?.success && isMounted) {
          const fetchedData = response.data.data;
          setData(fetchedData);
          setAmountPaid(fetchedData.balance ? fetchedData.balance.toString() : '0');
          if (fetchedData.gatewayConfig?.preferredGateway === 'bank_transfer' && fetchedData.gatewayConfig?.enableBankTransfer) {
            setSelectedPayMethod('bank_transfer');
          } else if (fetchedData.gatewayConfig?.enableUpi === false && fetchedData.gatewayConfig?.enableBankTransfer) {
            setSelectedPayMethod('bank_transfer');
          } else {
            setSelectedPayMethod('upi');
          }

          if (fetchedData.lastPayment?.billImageUrl) {
            setUploadedScreenshot(fetchedData.lastPayment.billImageUrl);
          }
          if (fetchedData.lastPayment?.transactionId) {
            setTransactionId(fetchedData.lastPayment.transactionId);
          }

          if (fetchedData.balance <= 0) {
            setIsPaid(true);
            if (fetchedData.lastPayment) {
              setPaymentId(fetchedData.lastPayment.paymentId || fetchedData.lastPayment.utr || '');
              setAmountPaid(fetchedData.lastPayment.amount ? fetchedData.lastPayment.amount.toString() : '0');
              const dateObj = new Date(fetchedData.lastPayment.date || Date.now());
              setReceiptNo(`RCP-${dateObj.getFullYear()}${(dateObj.getMonth() + 1).toString().padStart(2, '0')}${dateObj.getDate().toString().padStart(2, '0')}-${String(paymentToken).slice(-4).toUpperCase()}`);
              setPaymentDate(dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }));
              setPaymentTime(dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }));
            }
          }
        } else if (isMounted) {
          setError(response.data?.message || 'Invalid or payment link.');
        }
      } catch (err) {
        if (isMounted) {
          setError(err.response?.data?.message || 'Failed to load checkout details. The link may have expired.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchCheckoutInfo();

    return () => {
      isMounted = false;
    };
  }, [paymentToken]);

  // Loading Screen
  if (verifyingPayment || loading) {
    return (
      <div 
        className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 font-sans text-slate-800 antialiased"
        style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
      >
        <div className="flex flex-col items-center gap-3 text-center max-w-sm w-full bg-white p-8 rounded-3xl shadow-sm border border-slate-200/80">
          <div className="w-10 h-10 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-900 font-bold text-base">
            {verifyingPayment ? 'Verifying Payment...' : 'Loading Checkout...'}
          </p>
          <p className="text-slate-500 font-medium text-xs leading-relaxed">
            {verifyingPayment ? verifyingStatusMsg : 'Fetching statement and account details...'}
          </p>
        </div>
      </div>
    );
  }

  // Error Screen
  if (error) {
    return (
      <div 
        className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 font-sans text-slate-800 antialiased"
        style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
      >
        <div className="max-w-sm w-full bg-white border border-slate-200/80 rounded-3xl p-8 text-center shadow-sm space-y-5">
          <div className="w-14 h-14 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto border border-rose-100">
            <FaTimesCircle size={32} className="text-rose-500" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Payment Link Unavailable</h2>
            <p className="text-slate-500 text-xs leading-relaxed font-medium">
              {error}
            </p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-500 text-left border border-slate-100">
            Payment links expire after Paid or security timeout. Please contact the shopkeeper for a new link if needed.
          </div>
          <Link
            to="/"
            className="inline-block w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition-all no-underline shadow-sm"
          >
            Return to AI Digital Khata
          </Link>
        </div>
      </div>
    );
  }

  const storeName = data?.storeName || 'AI Digital Khata';
  const customerName = data?.customerName || 'Valued Customer';
  const customerPhone = data?.customerPhone || '';
  const balance = data?.balance || 0;

  // Render Clean Success / Receipt View when Paid
  if ((isPaid || balance <= 0) && data) {
    const amountVal = parseFloat(amountPaid) || data.lastPayment?.amount || 0;
    const activeReceiptNo = receiptNo || `RCP-${new Date().getFullYear()}${(new Date().getMonth() + 1).toString().padStart(2, '0')}${new Date().getDate().toString().padStart(2, '0')}-${String(paymentToken).slice(-4).toUpperCase()}`;
    const activeDate = paymentDate || new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const activeTime = paymentTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const activePaymentId = paymentId || data.lastPayment?.paymentId || data.lastPayment?.utr || '';

    const wasAlreadyPaidOnLoad = (data.balance <= 0);
    const finalBalanceVal = wasAlreadyPaidOnLoad ? Math.max(0, balance) : Math.max(0, balance - amountVal);

    return (
      <div 
        className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between items-center py-6 sm:py-10 px-4 font-sans text-slate-800 antialiased print:bg-white print:p-0"
        style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
      >
        <div className="w-full max-w-md flex items-center justify-between text-xs text-slate-500 mb-2 print:hidden">
          <Link 
            to="/"
            className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium transition-colors no-underline"
          >
            <FaArrowLeft size={11} />
            <span>AI Digital Khata</span>
          </Link>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60">
            <FaCheck size={9} />
            <span>Payment Done</span>
          </span>
        </div>

        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 space-y-6 print:border-none print:shadow-none print:p-0">
          {/* Success Banner */}
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-100">
              <FaCheckCircle size={32} className="text-emerald-500" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Payment Successful</h1>
          </div>

          {/* Amount Summary */}
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 divide-y divide-slate-200/60 space-y-2.5 text-xs">
            <div className="flex justify-between items-center pb-2.5 first:pt-0">
              <span className="text-slate-500 font-medium">Amount Paid</span>
              <span className="text-base font-extrabold text-emerald-600">₹{amountVal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center py-2.5">
              <span className="text-slate-500 font-medium">Remaining Due Balance</span>
              <span className="text-xs font-bold text-slate-800">
                ₹{finalBalanceVal.toFixed(2)} {finalBalanceVal === 0 ? '(All Dues Cleared)' : ''}
              </span>
            </div>
            <div className="flex justify-between items-center py-2.5">
              <span className="text-slate-500 font-medium">Receipt No.</span>
              <span className="font-mono text-slate-800 font-medium">{activeReceiptNo}</span>
            </div>
            {activePaymentId && (
              <div className="flex justify-between items-center py-2.5">
                <span className="text-slate-500 font-medium">Transaction Ref ID</span>
                <span className="font-mono text-[11px] text-slate-800 font-medium truncate max-w-[180px]">{activePaymentId}</span>
              </div>
            )}
            <div className="flex justify-between items-center pt-2.5">
              <span className="text-slate-500 font-medium">Date & Time</span>
              <span className="text-slate-700 font-medium">{activeDate}, {activeTime}</span>
            </div>
          </div>

          {/* Customer & Store Info */}
          <div className="bg-white rounded-xl border border-slate-100 p-3 text-xs space-y-1.5 text-slate-600">
            <div className="flex justify-between">
              <span className="text-slate-400 font-medium">Store</span>
              <span className="font-semibold text-slate-800">{storeName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-medium">Customer</span>
              <span className="font-semibold text-slate-800">{customerName}</span>
            </div>
            {(completedMethod || data?.lastPayment?.paymentMethod) && (
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">Payment Method</span>
                <span className="font-bold uppercase text-slate-800">{completedMethod || data?.lastPayment?.paymentMethod}</span>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 p-3 text-[11px] font-semibold text-emerald-800 text-center print:hidden">
            Khata AI automatically sends your official PDF receipt to{' '}
            <strong>{data?.customerEmail || 'your registered email'}</strong>.
          </div>

          {/* Upload Payment Screenshot Proof Card */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3.5 print:hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                  <FaCamera size={14} />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 tracking-tight">Payment Screenshot / Proof</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Uploaded screenshot will be visible to merchant in transactions section</p>
                </div>
              </div>
              {uploadedScreenshot && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                  <FaCheck size={8} /> Attached
                </span>
              )}
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleScreenshotUpload}
              accept="image/*"
              className="hidden"
            />

            {uploadedScreenshot ? (
              <div className="space-y-2.5">
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900/5 group max-h-56 flex items-center justify-center">
                  <img
                    src={uploadedScreenshot}
                    alt="Payment Screenshot Proof"
                    className="w-full max-h-56 object-contain rounded-xl"
                  />
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <a
                      href={uploadedScreenshot}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-white text-slate-800 text-xs font-bold rounded-lg shadow-sm no-underline inline-flex items-center gap-1.5"
                    >
                      View Full Size
                    </a>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1">
                    <FaCheckCircle size={12} /> Successfully attached to ledger
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={screenshotUploading}
                    className="text-[11px] font-bold text-slate-600 hover:text-slate-900 underline bg-transparent border-none cursor-pointer p-0"
                  >
                    {screenshotUploading ? 'Uploading...' : 'Replace Screenshot'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={screenshotUploading}
                className="w-full py-5 px-4 border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/70 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-all group"
              >
                {screenshotUploading ? (
                  <>
                    <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                    <span className="text-xs font-bold text-slate-700">Uploading & Saving Screenshot...</span>
                  </>
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-full bg-emerald-100/70 group-hover:bg-emerald-200/80 text-emerald-700 flex items-center justify-center transition-colors">
                      <FaUpload size={16} />
                    </div>
                    <div className="text-center">
                      <span className="text-xs font-bold text-slate-800 block">Upload Bank / UPI Payment Screenshot</span>
                      <span className="text-[11px] text-slate-500 font-medium block mt-0.5">Instant proof saved to merchant app (PNG, JPG)</span>
                    </div>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-2 print:hidden">
            <a
              href={`${API.defaults.baseURL}/reminders/checkout/${paymentToken}/receipt`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm no-underline"
            >
              <FaDownload size={12} />
              <span>Download Official PDF Receipt</span>
            </a>
            <button
              onClick={() => window.print()}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all border border-slate-200 cursor-pointer"
            >
              <FaPrint size={12} />
              <span>Print Receipt</span>
            </button>
          </div>
        </div>

        <footer className="w-full max-w-md text-center py-4 text-[11px] text-slate-400 font-medium print:hidden">
          AI Digital Khata &bull; Official Payment Receipt
        </footer>
      </div>
    );
  }

  // Active Checkout State
  const outstandingBalance = balance;
  const currentPayAmount = paymentMode === 'full' 
    ? outstandingBalance 
    : (parseFloat(amountPaid) || outstandingBalance);

  return (
    <div 
      className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between items-center py-6 sm:py-10 px-4 font-sans text-slate-800 antialiased"
      style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
    >
      {/* Top minimal brand / navigation */}
      <div className="w-full max-w-md flex items-center justify-between text-xs text-slate-500 mb-2">
        <Link 
          to="/"
          className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium transition-colors no-underline"
        >
          <FaArrowLeft size={11} />
          <span>AI Digital Khata</span>
        </Link>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
          <FaShieldAlt size={10} className="text-emerald-600" />
          <span>Verified Merchant</span>
        </span>
      </div>

      {/* Main Clean Fintech Card */}
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-8 space-y-5 sm:space-y-6">
        {/* Store Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white font-extrabold text-lg flex items-center justify-center mx-auto shadow-sm">
            {(storeName || 'S').charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">{storeName}</h1>
            <p className="text-xs text-slate-500 font-medium">Pay Your Dues</p>
          </div>
        </div>

        {/* Visual Focus: Outstanding Balance */}
        <div className="text-center py-4 px-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Balance
          </span>
          <div className="text-4xl sm:text-5xl font-black text-slate-800">
            ₹{outstandingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Essential Information Only */}
        <div className="space-y-2.5 text-xs">
          <div className="flex justify-between items-center py-2 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Customer Name</span>
            <span className="text-slate-900 font-semibold">{customerName}</span>
          </div>
        </div>

        {/* Optional Partial Payment Selection */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Payment Amount</span>
            {outstandingBalance > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (paymentMode === 'full') {
                    setPaymentMode('partial');
                    setAmountPaid((Math.round(outstandingBalance / 2)).toString());
                  } else {
                    setPaymentMode('full');
                    setAmountPaid(outstandingBalance.toString());
                  }
                }}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer border-none bg-transparent p-0"
              >
                {paymentMode === 'full' ? 'Pay custom' : 'Pay full amount'}
              </button>
            )}
          </div>

          {paymentMode === 'partial' ? (
            <div className="space-y-2 animate-fadeIn">
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                <input
                  type="number"
                  step="any"
                  min="1"
                  max={outstandingBalance}
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="Enter amount"
                  className="w-full pl-8 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/10"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Pay:</span>
                <div className="flex gap-1.5">
                  {[0.25, 0.5, 0.75].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setAmountPaid(Math.max(1, Math.round(outstandingBalance * pct)).toString())}
                      className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer border-none"
                    >
                      {pct * 100}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Payment Method Tabs (Zero API Keys — Direct Merchant UPI / QR & Bank Transfer) */}
        {(() => {
          const gwCfg = data?.gatewayConfig || {};
          const bankDetails = gwCfg.bankDetails;
          const upiEnabled = gwCfg.enableUpi !== false;
          const bankEnabled = Boolean(gwCfg.enableBankTransfer && bankDetails?.accountNumber && bankDetails?.ifsc);
          const hasUpiId = Boolean(data?.upiId && data.upiId.trim());
          const safeAmt = Math.max(1, Number(currentPayAmount || 0)).toFixed(2);
          const upiDeepLink = hasUpiId
            ? `upi://pay?pa=${encodeURIComponent(data.upiId.trim())}&pn=${encodeURIComponent(storeName)}&am=${safeAmt}&cu=INR&tn=${encodeURIComponent(`Khata payment - ${customerName}`)}`
            : '';
          const qrUrl = upiDeepLink
            ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiDeepLink)}`
            : '';

          return (
            <div className="space-y-4">
              {(upiEnabled || bankEnabled) && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 block text-left">
                    Choose Direct Payment Method
                  </span>
                  <div className={`grid ${upiEnabled && bankEnabled ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                    {upiEnabled && (
                      <button
                        type="button"
                        onClick={() => setSelectedPayMethod('upi')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          selectedPayMethod === 'upi'
                            ? 'border-red-700 bg-red-50/70 ring-1 ring-red-700/20'
                            : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                        }`}
                      >
                        <FaQrcode className={selectedPayMethod === 'upi' ? 'text-red-700' : 'text-slate-600'} size={15} />
                        <div className="min-w-0">
                          <div className={`text-[11px] font-extrabold ${selectedPayMethod === 'upi' ? 'text-red-800' : 'text-slate-800'}`}>
                            UPI / QR Pay
                          </div>
                          <div className="text-[9.5px] text-slate-500 font-medium leading-tight truncate">
                            GPay, PhonePe, Paytm, BHIM
                          </div>
                        </div>
                      </button>
                    )}
                    {bankEnabled && (
                      <button
                        type="button"
                        onClick={() => setSelectedPayMethod('bank_transfer')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          selectedPayMethod === 'bank_transfer'
                            ? 'border-red-700 bg-red-50/70 ring-1 ring-red-700/20'
                            : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                        }`}
                      >
                        <FaUniversity className={selectedPayMethod === 'bank_transfer' ? 'text-red-700' : 'text-slate-600'} size={15} />
                        <div className="min-w-0">
                          <div className={`text-[11px] font-extrabold ${selectedPayMethod === 'bank_transfer' ? 'text-red-800' : 'text-slate-800'}`}>
                            Bank Transfer
                          </div>
                          <div className="text-[9.5px] text-slate-500 font-medium leading-tight truncate">
                            IMPS / NEFT / RTGS
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Direct UPI / Dynamic QR Panel */}
              {selectedPayMethod === 'upi' && upiEnabled && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 text-center">
                  {hasUpiId ? (
                    <>
                      <div className="inline-block p-2.5 bg-white rounded-2xl border border-slate-200 shadow-xs mx-auto">
                        <img
                          src={qrUrl}
                          alt={`UPI QR Code for ${data.upiId}`}
                          className="w-36 h-36 sm:w-44 sm:h-44 object-contain block"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium m-0">
                        Scan QR with GPay, PhonePe, Paytm or any UPI app to pay{' '}
                        <strong className="text-slate-900">₹{safeAmt}</strong> directly to{' '}
                        <strong className="text-slate-900">{storeName}</strong>
                      </p>

                      <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                        <div className="text-left min-w-0">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase block">Merchant UPI ID</span>
                          <span className="font-mono text-xs font-bold text-slate-800 truncate block">{data.upiId}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('upi', data.upiId)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 border-none cursor-pointer shrink-0"
                        >
                          {copiedField === 'upi' ? <FaCheck size={10} className="text-emerald-600" /> : <FaRegCopy size={11} />}
                          <span>{copiedField === 'upi' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <div className={`grid ${data?.ownerPhone ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const resp = await fetch(qrUrl);
                              const blob = await resp.blob();
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `UPI-QR-${safeAmt}.png`;
                              document.body.appendChild(a);
                              a.click();
                              document.body.removeChild(a);
                              URL.revokeObjectURL(url);
                              toast.success('QR saved! Open your UPI app -> Scan from Gallery.');
                            } catch {
                              window.open(qrUrl, '_blank');
                            }
                          }}
                          className="py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FaDownload size={11} />
                          <span>Save QR</span>
                        </button>

                        {data?.ownerPhone && (
                          <button
                            type="button"
                            onClick={() => copyText('phone', data.ownerPhone)}
                            className="py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {copiedField === 'phone' ? <FaCheck size={10} className="text-emerald-600" /> : <FaRegCopy size={11} />}
                            <span>{copiedField === 'phone' ? 'Number Copied' : `Copy ${data.ownerPhone}`}</span>
                          </button>
                        )}
                      </div>

                      <a
                        href={upiDeepLink}
                        className="w-full py-3.5 px-5 bg-red-900 hover:bg-red-700 active:scale-[0.99] text-white rounded-2xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2 no-underline"
                      >
                        <FaMobileAlt size={15} />
                        <span>Pay ₹{safeAmt} via UPI App</span>
                      </a>
                      <p className="text-[10.5px] text-slate-400 m-0 leading-snug">
                        If your UPI app shows a risk alert on direct launch, use <strong>Save QR</strong> (Scan from Gallery) or <strong>Copy</strong> UPI ID / mobile number above.
                      </p>
                    </>
                  ) : (
                    <div className="py-3 text-xs text-slate-600 space-y-1">
                      <p className="font-bold text-slate-800 m-0">Merchant UPI ID not configured yet</p>
                      <p className="m-0 text-[11px] text-slate-500">
                        Please contact {storeName} {data?.ownerPhone ? `(${data.ownerPhone})` : ''} or upload your payment screenshot below after paying.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Direct Bank Transfer (IMPS / NEFT) Panel */}
              {selectedPayMethod === 'bank_transfer' && bankEnabled && bankDetails && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-left text-xs">
                  <div className="font-bold text-slate-800 text-xs flex items-center justify-between">
                    <span>Transfer ₹{safeAmt} via IMPS / NEFT</span>
                    {bankDetails.bankName && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                        {bankDetails.bankName}
                      </span>
                    )}
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
                    <div className="p-2.5 flex items-center justify-between">
                      <span className="text-slate-400">Account Name</span>
                      <span className="font-bold text-slate-800">{bankDetails.accountName}</span>
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Account Number</span>
                        <span className="font-mono font-bold text-slate-900">{bankDetails.accountNumber}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText('acc', bankDetails.accountNumber)}
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold border-none cursor-pointer"
                      >
                        {copiedField === 'acc' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-slate-400 block text-[10px]">IFSC Code</span>
                        <span className="font-mono font-bold text-slate-900">{bankDetails.ifsc}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText('ifsc', bankDetails.ifsc)}
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold border-none cursor-pointer"
                      >
                        {copiedField === 'ifsc' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Screenshot Upload OR UTR Entry to Settle Ledger */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <div className="text-left">
                  <h3 className="text-xs font-extrabold text-slate-900 m-0">
                    After Paying: Upload Screenshot or Enter UTR
                  </h3>
                  <p className="text-[11px] text-slate-500 m-0 mt-0.5">
                    Your screenshot & payment appear immediately in the store&apos;s Transaction History, and Khata AI emails your PDF bill.
                  </p>
                </div>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleScreenshotUpload}
                  accept="image/*"
                  className="hidden"
                />

                <button
                  type="button"
                  id="pay-now-button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitting || screenshotUploading}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-xl font-bold text-xs transition-all border-none flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {screenshotUploading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Uploading &amp; Verifying Screenshot...</span>
                    </>
                  ) : (
                    <>
                      <FaCamera size={13} />
                      <span>Upload Payment Screenshot (Auto-Verify)</span>
                    </>
                  )}
                </button>

                <form onSubmit={handleConfirmWithUtr} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    placeholder="Or enter 12-digit UPI UTR / Ref ID"
                    className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={submitting || verifyingPayment}
                    className="px-4 py-2.5 sm:py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold border-none cursor-pointer transition disabled:opacity-50 shrink-0"
                  >
                    {submitting ? 'Verifying...' : 'Confirm'}
                  </button>
                </form>
              </div>
            </div>
          );
        })()}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => setShowDisputeModal(true)}
            className="w-full py-2 px-4 bg-rose-50/70 hover:bg-rose-50 text-rose-700 rounded-xl font-semibold text-xs transition-all border border-rose-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Discrepancy in balance? Raise a Dispute</span>
          </button>

          {disputesList.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2 text-left">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Your Submitted Disputes
              </div>
              {disputesList.slice(0, 3).map((d) => (
                <div key={d._id} className="text-xs bg-white p-2.5 rounded-lg border border-slate-200/80 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 capitalize">{d.reason.replace('_', ' ')}</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
                      {d.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px] m-0">{d.description}</p>
                  {d.resolutionNote && (
                    <p className="text-emerald-700 text-[11px] font-semibold m-0">
                      Shopkeeper Note: {d.resolutionNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-400 text-center font-medium flex items-center justify-center gap-1">
            <span>Direct Merchant Payment &bull; Zero Gateway Fees &bull; Khata AI Verified</span>
          </p>
        </div>
      </div>

      {/* Dispute Submission Modal */}
      {showDisputeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 m-0">Raise Digital Dispute</h3>
              <button
                type="button"
                onClick={() => setShowDisputeModal(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold border-none bg-transparent cursor-pointer"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmitDispute} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Issue Type</label>
                <select
                  value={disputeForm.reason}
                  onChange={(e) => setDisputeForm({ ...disputeForm, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
                >
                  <option value="incorrect_amount">Incorrect Amount</option>
                  <option value="already_paid">Already Paid Earlier</option>
                  <option value="unknown_entry">Unknown / Duplicate Entry</option>
                  <option value="wrong_item">Wrong Item / Bill</option>
                  <option value="other">Other Issue</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Disputed Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={disputeForm.amount}
                  onChange={(e) => setDisputeForm({ ...disputeForm, amount: e.target.value })}
                  placeholder={data?.balance ? String(data.balance) : '0'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Explain Issue</label>
                <textarea
                  rows={3}
                  required
                  value={disputeForm.description}
                  onChange={(e) => setDisputeForm({ ...disputeForm, description: e.target.value })}
                  placeholder="Describe why this entry or balance looks incorrect..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Attach Evidence (Optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleDisputeEvidence}
                  className="w-full text-xs text-slate-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDisputeModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDispute}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  {submittingDispute ? 'Submitting...' : 'Submit Dispute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Minimal Footer */}
      <footer className="w-full max-w-md text-center py-4 text-[11px] text-slate-400 font-medium">
        AI Digital Khata
      </footer>
    </div>
  );
}
