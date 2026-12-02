import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext.tsx';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const {
    firebaseUser,
    authLoading,
    statusLoading,
    adminStatus,
    authError,
    signInWithGoogle,
    signInWithEmail,
    sendResetEmail,
    claimFirstAdmin,
    logout,
  } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [showResetMode, setShowResetMode] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [adminName, setAdminName] = useState('');

  useEffect(() => {
    if (adminStatus?.isAuthorized) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [adminStatus?.isAuthorized, navigate]);

  useEffect(() => {
    if (firebaseUser?.displayName && !adminName) {
      setAdminName(firebaseUser.displayName);
    }
  }, [firebaseUser, adminName]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResetSuccess('');
    try {
      if (showResetMode) {
        await sendResetEmail(email);
        setResetSuccess('Password reset link sent if an account exists for this email.');
      } else {
        await signInWithEmail(email, password);
      }
    } catch {
      // error handled in context
    } finally {
      setBusy(false);
    }
  };

  const handleClaimFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await claimFirstAdmin(adminName || firebaseUser?.displayName || 'Hospital Administrator');
    } catch {
      // handled in context
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F8FC] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-7xl w-full mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#123B65] hover:text-[#16A6A1] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Hospital Website
        </Link>
      </div>

      <div className="w-full max-w-md mx-auto my-8 bg-white rounded-2xl border border-[#123B65]/15 shadow-sm p-6 sm:p-8">
        {/* Branding */}
        <div className="flex items-center gap-3 pb-6 border-b border-[#123B65]/10">
          <svg viewBox="0 0 32 32" className="w-9 h-9 shrink-0" aria-hidden="true" fill="none">
            <rect width="32" height="32" rx="8" fill="#123B65" />
            <path d="M14 8h4v6h6v4h-6v6h-4v-6H8v-4h6V8z" fill="#16A6A1" />
          </svg>
          <div>
            <h1 className="font-display font-bold text-lg text-[#123B65]">
              Sidhvin Hospital
            </h1>
            <p className="text-xs text-[#172B42]/70">
              Administrator Portal &middot; DBM Road, Chikkaballapur
            </p>
          </div>
        </div>

        {authLoading || statusLoading ? (
          <div className="py-10 text-center text-sm text-[#172B42]/70">
            Verifying administrator session...
          </div>
        ) : firebaseUser && adminStatus && !adminStatus.isAuthorized ? (
          <div className="mt-6 space-y-5">
            {adminStatus.needsFirstAdminSetup ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#F3F8FC] border border-[#16A6A1]/30">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#123B65]">
                    <ShieldCheck className="w-5 h-5 text-[#16A6A1]" />
                    <span>First-Time Administrator Setup</span>
                  </div>
                  <p className="text-xs text-[#172B42]/80 mt-2 leading-relaxed">
                    No administrator account has been initialized yet. Signed in as{' '}
                    <strong className="text-[#123B65]">{firebaseUser.email}</strong>.
                  </p>
                </div>

                {adminStatus.canClaimFirstAdmin ? (
                  <form onSubmit={handleClaimFirstAdmin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                        Administrator Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="Hospital Administrator"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {busy ? 'Setting Up...' : 'Claim Initial Super Admin Access'}
                    </button>
                  </form>
                ) : (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Initial administrator setup is restricted to the verified owner email address configured in Firestore security rules. Please sign in with the authorized owner Google account.
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Access Restricted</span>
                </div>
                <p className="text-xs leading-relaxed">
                  The account <strong>{firebaseUser.email}</strong> is not authorized in Sidhvin Hospital’s administrator directory. Ask an existing Super Administrator to authorize your email address.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#123B65]/20 text-sm font-medium text-[#123B65] hover:bg-[#F3F8FC] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out &amp; Switch Account
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="font-display font-bold text-lg text-[#123B65]">
                Authorized Staff Sign In
              </h2>
              <p className="text-xs text-[#172B42]/75 mt-1">
                Protected access for appointment management, doctor scheduling, and hospital settings.
              </p>
            </div>

            {authError && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {resetSuccess && (
              <div className="p-3.5 rounded-lg bg-[#F3F8FC] border border-[#16A6A1]/30 text-xs text-[#123B65] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A6A1] shrink-0 mt-0.5" />
                <span>{resetSuccess}</span>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
              <span>{busy ? 'Signing In...' : 'Sign in with Google'}</span>
            </button>

            <div className="pt-2 border-t border-[#123B65]/10">
              <button
                type="button"
                onClick={() => {
                  setShowEmailForm((prev) => !prev);
                  setShowResetMode(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#172B42]/75 hover:text-[#123B65] cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{showEmailForm ? 'Hide Email & Password Login' : 'Use Email & Password / Reset Password'}</span>
              </button>

              {showEmailForm && (
                <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1">
                      Administrator Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@sidhvinhospital.org"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                    />
                  </div>

                  {!showResetMode && (
                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetMode((prev) => !prev);
                        setResetSuccess('');
                      }}
                      className="text-[#16A6A1] hover:underline font-medium cursor-pointer"
                    >
                      {showResetMode ? 'Back to Login' : 'Forgot Password?'}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {busy
                      ? 'Processing...'
                      : showResetMode
                      ? 'Send Password Reset Email'
                      : 'Login with Email'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="text-center text-xs text-[#172B42]/60">
        Sidhvin Hospital (Old Manjunatha Hospital) &middot; Secure Role-Based Administration
      </p>
    </div>
  );
}
