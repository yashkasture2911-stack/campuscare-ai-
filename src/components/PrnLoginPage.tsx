import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import firestoreRulesText from '../../firestore.rules?raw';
import {
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from '../firebase';
import { saveUserProfile } from '../services/reportService';
import { NMIET_DEPARTMENTS, UserProfile, UserRole } from '../types';

interface PrnLoginPageProps {
  firebaseUser: FirebaseUser | null;
  needsProfileCompletion: boolean;
  firestorePermissionDenied?: boolean;
  intendedLabel?: string;
  onProfileSaved: (profile: UserProfile) => void;
  onRetryConnection?: () => Promise<void>;
}

function formatFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Incorrect email or password. Check your credentials or switch to Sign Up to create an account.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'This sign-in method is not enabled yet in Firebase Console (campuscare-ai-79679 → Authentication → Sign-in method).';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'This app domain must be added to Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing authentication.';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('FIRESTORE_PERMISSION_DENIED')) {
    return 'Firestore rules blocked profile write. Copy and publish firestore.rules in Firebase Console (campuscare-ai-79679 → Firestore Database → Rules), then click Re-check Rules.';
  }
  return raw;
}

export function PrnLoginPage({
  firebaseUser,
  needsProfileCompletion,
  firestorePermissionDenied,
  intendedLabel,
  onProfileSaved,
  onRetryConnection,
}: PrnLoginPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [prn, setPrn] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [department, setDepartment] = useState<string>(NMIET_DEPARTMENTS[0]);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [rulesCopied, setRulesCopied] = useState(false);

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setRulesCopied(true);
      setTimeout(() => setRulesCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const showRulesHelper =
    Boolean(firestorePermissionDenied) ||
    errorMsg.includes('firestore.rules') ||
    errorMsg.includes('Missing or insufficient permissions');

  const handleCompleteProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg('');
    setLoading(true);
    try {
      const saved = await saveUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || email,
        displayName: displayName || firebaseUser.displayName || 'NMIET Member',
        prn,
        role,
        department,
      });
      onProfileSaved(saved);
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        const cleanPrn = prn.trim().toUpperCase();
        if (!/^[A-Z0-9\-]{6,24}$/.test(cleanPrn)) {
          throw new Error('College PRN / Staff ID must be 6-24 letters, digits, or hyphens.');
        }
        if (displayName.trim().length < 2) {
          throw new Error('Please enter your full name.');
        }
        const credential = await signUpWithEmail(email, password, displayName);
        const saved = await saveUserProfile({
          uid: credential.user.uid,
          email: credential.user.email || email,
          displayName,
          prn: cleanPrn,
          role,
          department,
        });
        onProfileSaved(saved);
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setResetMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Enter your email address above first, then click Forgot password.');
      return;
    }
    setSendingReset(true);
    try {
      await sendPasswordReset(cleanEmail);
      setResetMsg(`Password reset email sent to ${cleanEmail}. Check your inbox or spam folder.`);
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSendingReset(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setResetMsg('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Official NMIET Banner & Privacy Explanation */}
        <div className="lg:col-span-6 bg-navy-900 text-white rounded-2xl overflow-hidden flex flex-col justify-between border border-navy-800">
          <div className="bg-white p-3">
            <img
              src="/assets/aistudio/image_f2813788.png"
              alt="PCET-NUTAN Nutan Maharashtra Institute of Engineering & Technology (NMIET) Campus, DTE Code 6310"
              referrerPolicy="no-referrer"
              className="w-full h-auto object-contain rounded-xl"
            />
          </div>
          <div className="p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2 text-blue-200 text-xs font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>NMIET Campus Account Gate · DTE Code 6310</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold leading-snug">
              Sign In or Sign Up Before Viewing Campus Reports & Completed Issues
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Create your NMIET account with your College PRN or Staff ID to access campus dashboards, track your
              submitted and completed reports, and submit issues privately.
            </p>
            <div className="pt-2 border-t border-white/15 text-xs text-blue-100 space-y-1">
              <p>· Your PRN, name, and email stay strictly inside your private profile</p>
              <p>· Zero personal identity is ever written to public campus report feeds</p>
              <p>· Sign in required before viewing user records or resolved campus issues</p>
            </div>
          </div>
        </div>

        {/* Right: Firebase Sign In / Sign Up / Google PRN Completion */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-center">
          {intendedLabel && (
            <p className="text-xs font-medium text-blue-700 mb-2">
              Sign in or sign up to continue to {intendedLabel}
            </p>
          )}

          {needsProfileCompletion && firebaseUser ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-navy-900">Complete Your NMIET Profile</h2>
                <p className="text-xs text-slate-600 mt-1">
                  Signed in as <strong className="text-navy-900">{firebaseUser.email}</strong>. Link your College PRN
                  or Staff ID to access campus dashboards and track your completed submissions.
                </p>
              </div>

              {(errorMsg || firestorePermissionDenied) && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-3 leading-relaxed">
                  <p>
                    {errorMsg ||
                      'Firestore access on campuscare-ai-79679 is currently blocked by default rules. Open Firebase Console → Firestore Database → Rules, paste the project rules below, and click Publish.'}
                  </p>
                  {showRulesHelper && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyRules()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-900 font-semibold hover:bg-red-100 transition-colors"
                      >
                        {rulesCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{rulesCopied ? 'Rules Copied' : 'Copy firestore.rules'}</span>
                      </button>
                      {onRetryConnection && (
                        <button
                          type="button"
                          onClick={() => void onRetryConnection()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900 text-white font-semibold hover:bg-red-800 transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Re-check Rules</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleCompleteProfile} className="space-y-4">
                <div>
                  <label htmlFor="complete-name" className="block text-sm font-semibold text-navy-900 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="complete-name"
                      type="text"
                      required
                      maxLength={100}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g., Aarav Sharma"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="complete-prn" className="block text-sm font-semibold text-navy-900 mb-1.5">
                    College PRN / Staff ID
                  </label>
                  <div className="relative">
                    <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="complete-prn"
                      type="text"
                      required
                      maxLength={24}
                      value={prn}
                      onChange={(e) => setPrn(e.target.value.toUpperCase())}
                      placeholder="e.g., 72210451K or FAC202601"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 font-mono text-sm text-navy-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="complete-role" className="block text-xs font-semibold text-navy-900 mb-1.5">
                      Campus Role
                    </label>
                    <select
                      id="complete-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-navy-900"
                    >
                      <option value="student">Student</option>
                      <option value="teacher">Teacher / Faculty</option>
                      <option value="staff">Non-teaching Staff</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="complete-dept" className="block text-xs font-semibold text-navy-900 mb-1.5">
                      Department
                    </label>
                    <select
                      id="complete-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-navy-900"
                    >
                      {NMIET_DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>Save PRN & Continue</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <button
                type="button"
                onClick={() => void signOutUser()}
                className="text-xs font-semibold text-slate-500 hover:text-navy-900 underline"
              >
                Sign out and use another account
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                    mode === 'signin' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg('');
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                    mode === 'signup' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Sign Up (New User)
                </button>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                  {errorMsg}
                </div>
              )}

              {resetMsg && (
                <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
                  {resetMsg}
                </div>
              )}

              <form onSubmit={handleEmailAuth} className="space-y-4">
                {mode === 'signup' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="auth-name" className="block text-xs font-semibold text-navy-900 mb-1.5">
                          Full Name
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="auth-name"
                            type="text"
                            required
                            maxLength={100}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Your full name"
                            className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="auth-prn" className="block text-xs font-semibold text-navy-900 mb-1.5">
                          College PRN / Staff ID
                        </label>
                        <div className="relative">
                          <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="auth-prn"
                            type="text"
                            required
                            maxLength={24}
                            value={prn}
                            onChange={(e) => setPrn(e.target.value.toUpperCase())}
                            placeholder="e.g., 72210451K"
                            className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 font-mono text-sm text-navy-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="auth-role" className="block text-xs font-semibold text-navy-900 mb-1.5">
                          Campus Role
                        </label>
                        <select
                          id="auth-role"
                          value={role}
                          onChange={(e) => setRole(e.target.value as UserRole)}
                          className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-navy-900"
                        >
                          <option value="student">Student</option>
                          <option value="teacher">Teacher / Faculty</option>
                          <option value="staff">Non-teaching Staff</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="auth-dept" className="block text-xs font-semibold text-navy-900 mb-1.5">
                          Department
                        </label>
                        <select
                          id="auth-dept"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-navy-900"
                        >
                          {NMIET_DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-sm font-semibold text-navy-900 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      maxLength={120}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@nmiet.edu.in or personal email"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="auth-password" className="block text-sm font-semibold text-navy-900">
                      {mode === 'signin' ? 'Password' : 'Create Password (min 6 characters)'}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => void handleForgotPassword()}
                        disabled={sendingReset || loading || googleLoading}
                        className="text-xs font-semibold text-blue-700 hover:text-navy-900 underline underline-offset-2 disabled:opacity-50"
                      >
                        {sendingReset ? 'Sending reset...' : 'Forgot password?'}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={64}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full h-11 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>{mode === 'signin' ? 'Sign In to CampusCare' : 'Create Account & Sign In'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200" />
                <span>or</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading || googleLoading}
                className="w-full h-11 border border-slate-300 bg-white text-navy-900 text-sm font-semibold rounded-xl hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-50"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
