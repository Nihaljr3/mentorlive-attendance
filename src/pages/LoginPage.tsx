import React, { useState } from 'react';
import type { AuthError } from '@supabase/supabase-js';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  BadgeCheck,
  ArrowRight,
  ShieldCheck,
  Users,
  CheckCircle2,
  Building2,
  Info,
  KeyRound,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
import type { UserRole } from '../types/attendance';
import { OFFICE_CONFIG, SINGLE_ADMIN } from '../data/mockData';
import { getIstDateParts } from '../utils/attendanceUtils';
import { supabase } from '../utils/supabase';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Modal } from '../components/ui/Modal';

const RECOVERY_REDIRECT_URL = 'http://localhost:5173';
const MIN_PASSWORD_LENGTH = 8;

interface LoginPageProps {
  onLogin: (role: UserRole, employeeId: string) => void;
  onNotify: (title: string, description?: string) => void;
  isRecoveryMode?: boolean;
  recoveryError?: string | null;
  passwordResetNotice?: string | null;
  onClearRecoveryError?: () => void;
  onClearPasswordResetNotice?: () => void;
  onRecoveryComplete?: () => void;
  onCancelRecovery?: () => void;
}

function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function formatResetEmailError(error: AuthError): string {
  const lowerMsg = error.message.toLowerCase();
  if (error.status === 429 || lowerMsg.includes('rate limit')) {
    return 'Too many password reset requests. Please wait a moment and try again.';
  }
  return error.message || 'Unable to send password recovery email right now.';
}

function isRecoverySessionInvalidError(error: AuthError): boolean {
  const lowerMsg = error.message.toLowerCase();
  const code = error.code?.toLowerCase() ?? '';
  return (
    error.name === 'AuthSessionMissingError' ||
    error.name === 'AuthInvalidJwtError' ||
    error.status === 401 ||
    error.status === 403 ||
    code === 'session_expired' ||
    code === 'session_not_found' ||
    code === 'bad_jwt' ||
    code === 'invalid_jwt' ||
    code === 'user_not_found' ||
    code === 'otp_expired' ||
    lowerMsg.includes('auth session missing') ||
    lowerMsg.includes('jwt expired') ||
    lowerMsg.includes('invalid jwt') ||
    lowerMsg.includes('session expired') ||
    lowerMsg.includes('session from session_id claim in jwt does not exist')
  );
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLogin,
  onNotify,
  isRecoveryMode = false,
  recoveryError = null,
  passwordResetNotice = null,
  onClearRecoveryError,
  onClearPasswordResetNotice,
  onRecoveryComplete,
  onCancelRecovery,
}) => {
  const [currentYear] = useState(() => getIstDateParts(new Date()).year);
  const [selectedRole, setSelectedRole] = useState<UserRole>('employee');
  const [employeeId, setEmployeeId] = useState('ML-1001');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSubmitted, setResetSubmitted] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [recoverySessionExpired, setRecoverySessionExpired] = useState(false);

  const handleRolePick = (role: UserRole) => {
    setSelectedRole(role);
    setEmployeeId(role === 'admin' ? SINGLE_ADMIN.id : 'ML-1001');
  };

  const openForgotPasswordModal = () => {
    setResetEmail('');
    setSubmittedEmail('');
    setResetError(null);
    setResetSubmitted(false);
    setIsSendingReset(false);
    onClearRecoveryError?.();
    onClearPasswordResetNotice?.();
    setForgotOpen(true);
  };

  const closeForgotPasswordModal = () => {
    if (isSendingReset) return;
    setForgotOpen(false);
    setResetError(null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onClearPasswordResetNotice?.();
    const cleanedId =
      employeeId.trim() || (selectedRole === 'admin' ? SINGLE_ADMIN.id : 'ML-1001');
    onLogin(selectedRole, cleanedId.toUpperCase());
  };

  const handleResetSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSendingReset) return;

    const cleanedEmail = resetEmail.trim();
    if (!cleanedEmail || !isValidEmailAddress(cleanedEmail)) {
      setResetError('Please enter a valid registered email address.');
      return;
    }

    setResetError(null);
    setIsSendingReset(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanedEmail, {
        redirectTo: RECOVERY_REDIRECT_URL,
      });

      if (error) {
        setResetError(formatResetEmailError(error));
        return;
      }

      setSubmittedEmail(cleanedEmail);
      setResetSubmitted(true);
      onNotify(
        'Recovery link requested',
        'Check your registered email inbox for password recovery instructions.'
      );
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Unable to send password recovery email right now. Please try again.'
      );
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleUpdatePasswordSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isUpdatingPassword) return;

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setUpdateError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`
      );
      return;
    }

    if (!newPassword.trim()) {
      setUpdateError('Password cannot consist solely of whitespace.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setUpdateError('Passwords do not match. Please enter the same password in both fields.');
      return;
    }

    setUpdateError(null);
    setRecoverySessionExpired(false);
    setIsUpdatingPassword(true);

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        await supabase.auth.signOut({ scope: 'local' });
        setRecoverySessionExpired(true);
        setUpdateError(
          'This password recovery link is invalid or has expired. Please request a new password reset link.'
        );
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        if (isRecoverySessionInvalidError(error)) {
          await supabase.auth.signOut({ scope: 'local' });
          setRecoverySessionExpired(true);
          setUpdateError(
            'This password recovery link is invalid or has expired. Please request a new password reset link.'
          );
          return;
        }

        setUpdateError(error.message || 'Unable to update password. Please try again.');
        return;
      }

      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        await supabase.auth.signOut({ scope: 'local' });
      }

      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setUpdateError(null);
      setRecoverySessionExpired(false);
      onRecoveryComplete?.();
    } catch (err) {
      setUpdateError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while updating your password. Please try again.'
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleRequestNewLinkFromExpiredRecovery = () => {
    setNewPassword('');
    setConfirmPassword('');
    setUpdateError(null);
    setRecoverySessionExpired(false);
    onCancelRecovery?.();
    openForgotPasswordModal();
  };

  const handleCancelRecoveryClick = () => {
    if (isUpdatingPassword) return;
    setNewPassword('');
    setConfirmPassword('');
    setUpdateError(null);
    setRecoverySessionExpired(false);
    onCancelRecovery?.();
  };

  const meetsMinLength = newPassword.length >= MIN_PASSWORD_LENGTH;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  return (
    <div className="relative min-h-screen bg-slate-50/70 flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8 overflow-hidden">
      {/* Top enterprise navy-to-violet accent strip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy-950 via-navy-800 to-violet-600" />

      {/* Subtle ambient background glows */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-violet-100/70 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-navy-100/60 blur-3xl" />

      {/* Top Subtle Status Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
          <Building2 className="h-3.5 w-3.5 text-navy-700" />
          <span>{OFFICE_CONFIG.locationLabel} · {OFFICE_CONFIG.officeTimeShort} IST</span>
        </div>
        {isRecoveryMode ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-600" />
            Supabase Auth · Password Recovery
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-600" />
            Demo Mode · Auth Not Connected
          </span>
        )}
      </header>

      {/* Centered Login / Set New Password Card Container */}
      <main className="relative z-10 my-auto flex flex-col items-center justify-center py-8 sm:py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size="lg" />
          <p className="mt-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-violet-600">
            {OFFICE_CONFIG.officeName} Workforce Attendance
          </p>
        </div>

        {isRecoveryMode ? (
          <div className="w-full max-w-[440px] rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl shadow-navy-950/[0.06]">
            <div className="text-center mb-5">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-violet-100">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
                Set a new password
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Create a new password for your mentorLive account.
              </p>
            </div>

            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-navy-100 bg-navy-50/60 px-3.5 py-2.5 text-xs text-navy-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
              <p className="leading-relaxed">
                Password must be at least <span className="font-semibold">8 characters</span>. After updating, you will be signed out and returned to the login screen.
              </p>
            </div>

            {updateError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="space-y-1.5">
                  <p className="font-medium leading-relaxed">{updateError}</p>
                  {recoverySessionExpired && (
                    <button
                      type="button"
                      onClick={handleRequestNewLinkFromExpiredRecovery}
                      className="font-semibold text-violet-700 hover:text-violet-800 underline focus:outline-none"
                    >
                      Request a new reset link
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleUpdatePasswordSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  New Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (updateError) setUpdateError(null);
                    }}
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    disabled={isUpdatingPassword || recoverySessionExpired}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm font-medium text-navy-950 placeholder:text-slate-400 shadow-sm focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/10 disabled:bg-slate-50 disabled:text-slate-400 transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    disabled={isUpdatingPassword || recoverySessionExpired}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:pointer-events-none transition-colors"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Confirm New Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (updateError) setUpdateError(null);
                    }}
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    disabled={isUpdatingPassword || recoverySessionExpired}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm font-medium text-navy-950 placeholder:text-slate-400 shadow-sm focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/10 disabled:bg-slate-50 disabled:text-slate-400 transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Hide confirm password'
                        : 'Show confirm password'
                    }
                    disabled={isUpdatingPassword || recoverySessionExpired}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:pointer-events-none transition-colors"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    meetsMinLength ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  At least 8 characters
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    passwordsMatch ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Passwords match
                </span>
              </div>

              <button
                type="submit"
                disabled={isUpdatingPassword || recoverySessionExpired}
                className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-navy-950/15 hover:bg-navy-900 focus:outline-none focus:ring-4 focus:ring-violet-500/20 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 transition-all"
              >
                {isUpdatingPassword ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <>
                    <span>Update Password</span>
                    <ArrowRight className="h-4 w-4 text-violet-300 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <button
                type="button"
                onClick={handleCancelRecoveryClick}
                disabled={isUpdatingPassword}
                className="text-xs font-semibold text-slate-500 hover:text-navy-950 hover:underline focus:outline-none disabled:opacity-50"
              >
                Cancel and return to login
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[440px] rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl shadow-navy-950/[0.06]">
            <div className="text-center mb-5">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
                Sign in to mentorLive
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Frontend UI preview with sample demo data.
              </p>
            </div>

            {recoveryError && (
              <div
                role="alert"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-rose-900">
                      Password Recovery Link Error
                    </p>
                    <p className="leading-relaxed">{recoveryError}</p>
                    <button
                      type="button"
                      onClick={openForgotPasswordModal}
                      className="font-semibold text-violet-700 hover:text-violet-800 underline focus:outline-none"
                    >
                      Request a new reset link
                    </button>
                  </div>
                </div>
                {onClearRecoveryError && (
                  <button
                    type="button"
                    onClick={onClearRecoveryError}
                    aria-label="Dismiss recovery error"
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 hover:text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {passwordResetNotice && (
              <div
                role="status"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold text-emerald-900">Password Updated</p>
                    <p className="mt-0.5 leading-relaxed">{passwordResetNotice}</p>
                  </div>
                </div>
                {onClearPasswordResetNotice && (
                  <button
                    type="button"
                    onClick={onClearPasswordResetNotice}
                    aria-label="Dismiss password update notice"
                    className="rounded-lg p-1 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Explicit Demo Disclaimer Banner */}
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-navy-100 bg-navy-50/60 px-3.5 py-2.5 text-xs text-navy-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
              <p className="leading-relaxed">
                This is a <span className="font-semibold">non-authenticated UI preview</span> using sample demo data. Real authentication will be connected via Supabase later.
              </p>
            </div>

            {/* Demo Role Switcher */}
            <div className="mb-5 rounded-xl border border-slate-200/80 bg-slate-100/75 p-1">
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => handleRolePick('employee')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    selectedRole === 'employee'
                      ? 'bg-white text-navy-950 shadow-sm ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:text-navy-950'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 text-violet-600" />
                  Employee Preview
                </button>
                <button
                  type="button"
                  onClick={() => handleRolePick('admin')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    selectedRole === 'admin'
                      ? 'bg-white text-navy-950 shadow-sm ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:text-navy-950'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-violet-600" />
                  Admin Preview
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="employee-id"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Employee ID (Demo)
                </label>
                <div className="relative mt-1.5">
                  <BadgeCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="employee-id"
                    type="text"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder={selectedRole === 'admin' ? 'ML-ADMIN' : 'e.g. ML-1001'}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-navy-950 placeholder:text-slate-400 shadow-sm focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/10 transition-all"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={openForgotPasswordModal}
                    className="text-xs font-semibold text-violet-600 hover:text-violet-700 hover:underline focus:outline-none"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Not verified in frontend preview"
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm font-medium text-navy-950 placeholder:text-slate-400 shadow-sm focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/10 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-navy-950/15 hover:bg-navy-900 focus:outline-none focus:ring-4 focus:ring-violet-500/20 active:scale-[0.99] transition-all"
              >
                <span>
                  {selectedRole === 'admin'
                    ? 'Open Admin Console (Demo)'
                    : 'Open Employee Portal (Demo)'}
                </span>
                <ArrowRight className="h-4 w-4 text-violet-300 transition-transform group-hover:translate-x-0.5" />
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center space-y-1">
              <p className="text-xs font-medium text-slate-500">
                Schedule: {OFFICE_CONFIG.workingDaysLabel} · {OFFICE_CONFIG.officeTimeShort} IST (Lunch {OFFICE_CONFIG.lunchBreakShort})
              </p>
              <p className="text-[11px] text-slate-400">
                Demo employee IDs: ML-1001 to ML-1014 · Single admin: {SINGLE_ADMIN.name} ({SINGLE_ADMIN.email})
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-5xl flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
        <span>© {currentYear} {OFFICE_CONFIG.appName}</span>
        <span>{OFFICE_CONFIG.timezone} · Weekly Holiday: {OFFICE_CONFIG.weeklyHoliday}</span>
      </footer>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={closeForgotPasswordModal}
        title="Reset password"
        subtitle="Enter your registered email address to receive a password recovery link."
        maxWidthClass="max-w-md"
      >
        {resetSubmitted ? (
          <div className="space-y-4 text-center py-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-navy-950">
                Check Your Email
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
                If an account is registered for{' '}
                <span className="font-semibold text-navy-900">{submittedEmail}</span>,
                we have sent a password recovery link. Open the link from your inbox to
                set a new password.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForgotPasswordModal}
              className="w-full rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-900"
            >
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
            {resetError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <p className="font-medium leading-relaxed">{resetError}</p>
              </div>
            )}

            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Registered Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-email"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetError) setResetError(null);
                  }}
                  placeholder="name@company.com"
                  autoComplete="email"
                  disabled={isSendingReset}
                  required
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Use the email address associated with your Supabase user account.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeForgotPasswordModal}
                disabled={isSendingReset}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSendingReset}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSendingReset && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSendingReset ? 'Sending Link...' : 'Send Reset Link'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

