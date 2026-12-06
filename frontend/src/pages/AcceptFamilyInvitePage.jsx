import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import API from '../api/axios';
import Logo from '../components/Common/Logo';
import { HiOutlineEye, HiOutlineEyeOff, HiOutlineCheckCircle } from 'react-icons/hi';
import { toast } from 'react-toastify';

export default function AcceptFamilyInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const emailFromLink = searchParams.get('email') || '';
  const tokenFromLink = searchParams.get('token') || '';

  const [email, setEmail] = useState(emailFromLink);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pin, setPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!tokenFromLink) {
      setError('Missing email verification token. Please click the verification button directly from your invitation email.');
      return;
    }

    if (!email.trim() || !code.trim()) {
      setError('Please enter your email and the 6-character acceptance code from the shop owner.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!/^\d{4}$/.test(pin)) {
      setError('Security PIN must be exactly 4 digits.');
      return;
    }

    setLoading(true);
    try {
      const res = await API.post('/family/accept-invite', {
        email: email.trim(),
        token: tokenFromLink,
        code: code.trim().toUpperCase(),
        password,
        pin,
      });
      setSuccess(
        res.data?.message ||
          'Email & code verified! Waiting for Primary Shop Owner approval before you can sign in.'
      );
      toast.success('Verified! Waiting for Primary Shop Owner approval.');
    } catch (err) {
      const msg = err.response?.data?.message || 'Verification failed. Check your code and try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center udhaar-page-bg p-5 relative overflow-hidden">
      <div className="w-full max-w-md p-8 sm:p-10 bg-pure-white border border-soft-gray rounded-3xl shadow-xl relative z-10">
        <div className="text-center mb-6">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center p-3 shadow-md">
            <Logo />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mb-1 font-jakarta">Verify & Activate Invite</h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Enter the owner&apos;s acceptance code and create your private password &amp; PIN
          </p>
        </div>

        {tokenFromLink ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 mb-4 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5">
            <HiOutlineCheckCircle size={16} />
            <span>Email verification link detected</span>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 text-amber-800 text-xs text-center font-semibold">
            Open this page using the <strong>Verify Email &amp; Set Password</strong> button inside your invitation email.
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 mb-4 text-[#DC2626] text-sm text-center font-semibold">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 mb-4 text-emerald-700 text-sm text-center font-bold">
            {success}
          </div>
        )}

        <form className="space-y-4 text-left" onSubmit={handleSubmit}>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Invited Email Address
            </label>
            <input
              type="email"
              required
              readOnly={!!emailFromLink}
              disabled={loading || !!success}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm font-medium outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Acceptance Code from Shop Owner
            </label>
            <input
              type="text"
              required
              maxLength={10}
              disabled={loading || !!success}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="••••••"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 text-base font-sans font-extrabold tracking-[0.35em] text-center uppercase focus:bg-white focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Create Password (Min 8 chars)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                disabled={loading || !!success}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm font-medium focus:bg-white focus:border-[#DC2626] outline-none pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-none text-slate-400 cursor-pointer p-1"
              >
                {showPassword ? <HiOutlineEyeOff size={18} /> : <HiOutlineEye size={18} />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                disabled={loading || !!success}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm font-medium focus:bg-white focus:border-[#DC2626] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                4-Digit Security PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                disabled={loading || !!success}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm font-bold tracking-[0.35em] text-center focus:bg-white focus:border-[#DC2626] outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !!success || !tokenFromLink}
            className="w-full py-3.5 px-6 font-extrabold text-sm rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-all shadow-md hover:shadow-lg active:scale-[0.99] cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Verifying Invitation...' : 'Verify & Request Owner Approval'}
          </button>
        </form>

        <div className="text-center mt-5 text-xs sm:text-sm text-slate-500 font-medium">
          Already activated? <Link to="/login" className="text-[#DC2626] font-extrabold hover:underline ml-1">Sign In</Link>
        </div>
      </div>
    </div>
  );
}
