import React, { useEffect, useState } from 'react';
import type { AuthError } from '@supabase/supabase-js';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  BadgeCheck,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Building2,
  KeyRound,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
import { OFFICE_CONFIG } from '../data/mockData';
import { getIstDateParts } from '../utils/attendanceUtils';
import { supabase } from '../utils/supabase';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Modal } from '../components/ui/Modal';

const MIN_PASSWORD_LENGTH = 8;
const RECOVERY_SESSION_STORAGE_KEY = 'mentorlive_password_recovery';

function hasRecoveryStorageFlag(): boolean {
  try {
    return window.sessionStorage.getItem(RECOVERY_SESSION_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function clearRecoveryStorageFlag(): void {
  try {
    window.sessionStorage.removeItem(RECOVERY_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export interface LoginVerificationResult {
  ok: boolean;
  error?: string;
}

interface LoginEmployeeResponse {
  success?: boolean;
  session?: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    token_type?: string;
  };
  user?: {
    id?: string;
    employee_code?: string;
    full_name?: string;
    email?: string;
    role?: string;
    department?: string;
    job_title?: string;
  };
  error?: string;
  message?: string;
}

interface LoginPageProps {
  onAuthenticated: () => Promise<LoginVerificationResult>;
  onNotify: (title: string, description?: string) => void;
  authError?: string | null;
  isRecoveryMode?: boolean;
  recoveryError?: string | null;
  passwordResetNotice?: string | null;
  onClearAuthError?: () => void;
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

async function extractFunctionErrorMessage(
  error: unknown,
  fallbackMessage: string
): Promise<string> {
  if (error && typeof error === 'object') {
    const maybeContext = (error as { context?: unknown }).context;
    if (maybeContext instanceof Response) {
      try {
        const cloned = maybeContext.clone();
        const body = (await cloned.json()) as {
          error?: unknown;
          message?: unknown;
        };
        if (typeof body.error === 'string' && body.error.trim()) {
          return body.error;
        }
        if (typeof body.message === 'string' && body.message.trim()) {
          return body.message;
        }
      } catch {
        // Response body was not JSON; fall back to error.message
      }
    }
    const maybeMessage = (error as { message?: unknown }).message;
    if (typeof maybeMessage === 'string' && maybeMessage.trim()) {
      return maybeMessage;
    }
  }
  return fallbackMessage;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onAuthenticated,
  onNotify,
  authError = null,
  isRecoveryMode = false,
  recoveryError = null,
  passwordResetNotice = null,
  onClearAuthError,
  onClearRecoveryError,
  onClearPasswordResetNotice,
  onRecoveryComplete,
  onCancelRecovery,
}) => {
  const [currentYear] = useState(() => getIstDateParts(new Date()).year);
  const [employeeCode, setEmployeeCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!isRecoveryMode) return;

    let cancelled = false;

    const validateRecoverySession = async () => {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (cancelled) return;

        if (sessionError || !sessionData.session) {
          clearRecoveryStorageFlag();
          await supabase.auth.signOut({ scope: 'local' });
          if (cancelled) return;
          setRecoverySessionExpired(true);
          setUpdateError(
            'This password recovery link is invalid or has expired. Please request a new password reset link.'
          );
          return;
        }

        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (cancelled) return;

        if (
          (userError && isRecoverySessionInvalidError(userError)) ||
          (!userError && !userData.user)
        ) {
          clearRecoveryStorageFlag();
          await supabase.auth.signOut({ scope: 'local' });
          if (cancelled) return;
          setRecoverySessionExpired(true);
          setUpdateError(
            'This password recovery link is invalid or has expired. Please request a new password reset link.'
          );
          return;
        }

        setRecoverySessionExpired(false);
      } catch {
        if (!cancelled) {
          setUpdateError(
            'Unable to verify your password recovery session right now. Please try again.'
          );
        }
      }
    };

    void validateRecoverySession();

    return () => {
      cancelled = true;
    };
  }, [isRecoveryMode]);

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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSigningIn || isRecoveryMode || hasRecoveryStorageFlag()) return;

    onClearPasswordResetNotice?.();
    onClearRecoveryError?.();
    onClearAuthError?.();

    const cleanedCode = employeeCode.trim().toUpperCase();
    if (!cleanedCode) {
      setLoginError('Please enter your employee code.');
      return;
    }

    if (!password) {
      setLoginError('Please enter your password.');
      return;
    }

    setLoginError(null);
    setIsSigningIn(true);

    try {
      const { data, error } = await supabase.functions.invoke<LoginEmployeeResponse>(
        'login-employee',
        {
          body: {
            employee_code: cleanedCode,
            password,
          },
        }
      );

      if (error) {
        const message = await extractFunctionErrorMessage(
          error,
          'Unable to sign in. Please check your employee code and password.'
        );
        setLoginError(message);
        return;
      }

      const accessToken = data?.session?.access_token;
      const refreshToken = data?.session?.refresh_token;

      if (!data || data.success !== true || !accessToken || !refreshToken) {
        const serverMessage =
          (typeof data?.error === 'string' && data.error.trim()) ||
          (typeof data?.message === 'string' && data.message.trim()) ||
          'Invalid employee code or password.';
        setLoginError(serverMessage);
        return;
      }

      const { data: sessionData, error: sessionError } =
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

      if (sessionError || !sessionData.session || !sessionData.user) {
        await supabase.auth.signOut({ scope: 'local' });
        setLoginError(
          sessionError?.message || 'Unable to establish an authenticated session.'
        );
        return;
      }

      const verification = await onAuthenticated();
      if (!verification.ok) {
        setLoginError(
          verification.error || 'Account verification failed. Access denied.'
        );
        return;
      }

      setPassword('');
      setShowPassword(false);
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while signing in. Please try again.'
      );
    } finally {
      setIsSigningIn(false);
    }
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
        redirectTo: window.location.origin,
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
    if (isUpdatingPassword || !isRecoveryMode) return;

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
        clearRecoveryStorageFlag();
        await supabase.auth.signOut({ scope: 'local' });
        setRecoverySessionExpired(true);
        setUpdateError(
          'This password recovery link is invalid or has expired. Please request a new password reset link.'
        );
        return;
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) {
        if (isRecoverySessionInvalidError(userError)) {
          clearRecoveryStorageFlag();
          await supabase.auth.signOut({ scope: 'local' });
          setRecoverySessionExpired(true);
          setUpdateError(
            'This password recovery link is invalid or has expired. Please request a new password reset link.'
          );
          return;
        }

        setUpdateError(
          userError.message || 'Unable to verify your password recovery session. Please try again.'
        );
        return;
      }

      if (!userData.user) {
        clearRecoveryStorageFlag();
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
          clearRecoveryStorageFlag();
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

      clearRecoveryStorageFlag();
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
    clearRecoveryStorageFlag();
    setNewPassword('');
    setConfirmPassword('');
    setUpdateError(null);
    setRecoverySessionExpired(false);
    onCancelRecovery?.();
    openForgotPasswordModal();
  };

  const handleCancelRecoveryClick = () => {
    if (isUpdatingPassword) return;
    clearRecoveryStorageFlag();
    setNewPassword('');
    setConfirmPassword('');
    setUpdateError(null);
    setRecoverySessionExpired(false);
    onCancelRecovery?.();
  };

  const meetsMinLength = newPassword.length >= MIN_PASSWORD_LENGTH;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const activeLoginError = loginError ?? authError;

  return (
    <div
      style={{ fontFamily: 'var(--ml-font-sans, "Poppins", system-ui, sans-serif)' }}
      className="relative min-h-screen bg-[#F7F4FA] text-[#242033] flex flex-col justify-between px-4 py-6 sm:px-6 sm:py-8 lg:px-8 overflow-hidden"
    >
      {/* Top Mentor Live purple-to-coral brand accent strip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#291448] via-[#54258B] to-[#FF6B62]" />

      {/* Subtle ambient lavender & purple glows */}
      <div className="pointer-events-none absolute -top-36 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#A77AD5]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-36 right-0 h-80 w-80 rounded-full bg-[#54258B]/[0.08] blur-3xl" />

      {/* Top Subtle Status Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#625D6B]">
          <Building2 className="h-3.5 w-3.5 text-[#54258B]" />
          <span>{OFFICE_CONFIG.locationLabel} · {OFFICE_CONFIG.officeTimeShort} IST</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E7DFEF] bg-white/90 px-3 py-1 text-xs font-semibold text-[#54258B] shadow-sm">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isRecoveryMode ? 'bg-[#FF6B62]' : 'bg-[#A77AD5]'
            }`}
          />
          {isRecoveryMode ? 'Supabase Auth · Password Recovery' : 'Supabase Auth · Connected'}
        </span>
      </header>

      {/* Centered Login / Set New Password Card Container */}
      <main className="relative z-10 my-auto flex flex-col items-center justify-center py-6 sm:py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size="lg" />
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.22em] text-[#54258B]">
            Learn<span className="text-[#FF6B62]">.</span> Grow<span className="text-[#FF6B62]">.</span> Shine<span className="text-[#FF6B62]">.</span>
          </p>
          <p className="mt-1 text-xs font-medium text-[#625D6B]">
            {OFFICE_CONFIG.officeName} Workforce Attendance
          </p>
        </div>

        {isRecoveryMode ? (
          <div className="w-full max-w-[440px] rounded-2xl border border-[#E7DFEF] bg-white p-6 sm:p-8 shadow-[0_8px_24px_rgba(41,20,72,0.08)]">
            <div className="text-center mb-5">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0E7F8] text-[#54258B] ring-1 ring-[#E7DFEF]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#291448]">
                Set a new password
              </h1>
              <p className="mt-1.5 text-sm text-[#625D6B]">
                Create a new password for your mentorLive account.
              </p>
            </div>

            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#E7DFEF] bg-[#F7F4FA] px-3.5 py-2.5 text-xs text-[#242033]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#54258B]" />
              <p className="leading-relaxed text-[#625D6B]">
                Password must be at least <span className="font-semibold text-[#291448]">8 characters</span>. After updating, you will be signed out and returned to the login screen.
              </p>
            </div>

            {updateError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#FF6B62]/45 bg-[#FFF5F4] px-3.5 py-3 text-xs text-[#242033]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B62]" />
                <div className="space-y-1.5">
                  <p className="font-medium leading-relaxed text-[#242033]">{updateError}</p>
                  {recoverySessionExpired && (
                    <button
                      type="button"
                      onClick={handleRequestNewLinkFromExpiredRecovery}
                      className="font-semibold text-[#54258B] hover:text-[#291448] underline focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/40 rounded"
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
                  className="block text-xs font-semibold uppercase tracking-wider text-[#625D6B]"
                >
                  New Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A77AD5]" />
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
                    className="w-full rounded-xl border border-[#E7DFEF] bg-white py-2.5 pl-10 pr-11 text-sm font-medium text-[#242033] placeholder:text-[#625D6B]/60 shadow-sm focus:border-[#A77AD5] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/25 disabled:bg-[#F7F4FA] disabled:text-[#625D6B]/60 transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    disabled={isUpdatingPassword || recoverySessionExpired}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#625D6B] hover:bg-[#F7F4FA] hover:text-[#54258B] focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/30 disabled:pointer-events-none transition-colors"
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
                  className="block text-xs font-semibold uppercase tracking-wider text-[#625D6B]"
                >
                  Confirm New Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A77AD5]" />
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
                    className="w-full rounded-xl border border-[#E7DFEF] bg-white py-2.5 pl-10 pr-11 text-sm font-medium text-[#242033] placeholder:text-[#625D6B]/60 shadow-sm focus:border-[#A77AD5] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/25 disabled:bg-[#F7F4FA] disabled:text-[#625D6B]/60 transition-all"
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
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#625D6B] hover:bg-[#F7F4FA] hover:text-[#54258B] focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/30 disabled:pointer-events-none transition-colors"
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
                  className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
                    meetsMinLength ? 'text-[#54258B] font-semibold' : 'text-[#625D6B]/70'
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${
                      meetsMinLength ? 'text-[#54258B]' : 'text-[#A77AD5]/70'
                    }`}
                  />
                  At least 8 characters
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
                    passwordsMatch ? 'text-[#54258B] font-semibold' : 'text-[#625D6B]/70'
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${
                      passwordsMatch ? 'text-[#54258B]' : 'text-[#A77AD5]/70'
                    }`}
                  />
                  Passwords match
                </span>
              </div>

              <button
                type="submit"
                disabled={isUpdatingPassword || recoverySessionExpired}
                className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#54258B] px-5 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(84,37,139,0.22)] hover:bg-[#452071] active:bg-[#391B60] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/35 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 transition-all"
              >
                {isUpdatingPassword ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#E7DFEF]" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <>
                    <span>Update Password</span>
                    <ArrowRight className="h-4 w-4 text-[#E7DFEF] transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 border-t border-[#E7DFEF] pt-4 text-center">
              <button
                type="button"
                onClick={handleCancelRecoveryClick}
                disabled={isUpdatingPassword}
                className="text-xs font-semibold text-[#625D6B] hover:text-[#291448] hover:underline focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/30 rounded disabled:opacity-50"
              >
                Cancel and return to login
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[440px] rounded-2xl border border-[#E7DFEF] bg-white p-6 sm:p-8 shadow-[0_8px_24px_rgba(41,20,72,0.08)]">
            <div className="text-center mb-6">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#291448]">
                Sign in to mentorLive
              </h1>
              <p className="mt-1.5 text-sm text-[#625D6B]">
                Enter your employee code and password to access your portal.
              </p>
            </div>

            {recoveryError && (
              <div
                role="alert"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-[#FF6B62]/45 bg-[#FFF5F4] px-3.5 py-3 text-xs text-[#242033]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B62]" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-[#291448]">
                      Password Recovery Link Error
                    </p>
                    <p className="leading-relaxed text-[#242033]">{recoveryError}</p>
                    <button
                      type="button"
                      onClick={openForgotPasswordModal}
                      className="font-semibold text-[#54258B] hover:text-[#291448] underline focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/40 rounded"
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
                    className="rounded-lg p-1 text-[#FF6B62] hover:bg-[#FF6B62]/15 hover:text-[#291448] transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {passwordResetNotice && (
              <div
                role="status"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-[#A77AD5]/45 bg-[#F7F4FA] px-3.5 py-3 text-xs text-[#242033]"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#54258B]" />
                  <div>
                    <p className="font-semibold text-[#291448]">Password Updated</p>
                    <p className="mt-0.5 leading-relaxed text-[#625D6B]">
                      {passwordResetNotice}
                    </p>
                  </div>
                </div>
                {onClearPasswordResetNotice && (
                  <button
                    type="button"
                    onClick={onClearPasswordResetNotice}
                    aria-label="Dismiss password update notice"
                    className="rounded-lg p-1 text-[#54258B] hover:bg-[#E7DFEF]/60 hover:text-[#291448] transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {activeLoginError && (
              <div
                role="alert"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-[#FF6B62]/45 bg-[#FFF5F4] px-3.5 py-3 text-xs text-[#242033]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B62]" />
                  <div>
                    <p className="font-semibold text-[#291448]">Sign-in Failed</p>
                    <p className="mt-0.5 leading-relaxed text-[#242033]">{activeLoginError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    onClearAuthError?.();
                  }}
                  aria-label="Dismiss sign-in error"
                  className="rounded-lg p-1 text-[#FF6B62] hover:bg-[#FF6B62]/15 hover:text-[#291448] transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="employee-code"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#625D6B]"
                >
                  Employee Code
                </label>
                <div className="relative mt-1.5">
                  <BadgeCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A77AD5]" />
                  <input
                    id="employee-code"
                    type="text"
                    value={employeeCode}
                    onChange={(e) => {
                      setEmployeeCode(e.target.value);
                      if (loginError) setLoginError(null);
                      if (authError) onClearAuthError?.();
                    }}
                    placeholder="e.g. ML-1001"
                    autoComplete="username"
                    disabled={isSigningIn}
                    className="w-full rounded-xl border border-[#E7DFEF] bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-[#242033] placeholder:text-[#625D6B]/60 shadow-sm focus:border-[#A77AD5] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/25 disabled:bg-[#F7F4FA] disabled:text-[#625D6B]/60 transition-all"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#625D6B]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={openForgotPasswordModal}
                    className="text-xs font-semibold text-[#54258B] hover:text-[#291448] hover:underline focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/30 rounded"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A77AD5]" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (loginError) setLoginError(null);
                      if (authError) onClearAuthError?.();
                    }}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    disabled={isSigningIn}
                    required
                    className="w-full rounded-xl border border-[#E7DFEF] bg-white py-2.5 pl-10 pr-11 text-sm font-medium text-[#242033] placeholder:text-[#625D6B]/60 shadow-sm focus:border-[#A77AD5] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/25 disabled:bg-[#F7F4FA] disabled:text-[#625D6B]/60 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={isSigningIn}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#625D6B] hover:bg-[#F7F4FA] hover:text-[#54258B] focus:outline-none focus:ring-2 focus:ring-[#A77AD5]/30 disabled:pointer-events-none transition-colors"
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
                disabled={isSigningIn}
                className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#54258B] px-5 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(84,37,139,0.22)] hover:bg-[#452071] active:bg-[#391B60] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/35 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 transition-all"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#E7DFEF]" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4 text-[#E7DFEF] transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 border-t border-[#E7DFEF] pt-4 text-center">
              <p className="text-xs font-medium text-[#625D6B]">
                Schedule: {OFFICE_CONFIG.workingDaysLabel} · {OFFICE_CONFIG.officeTimeShort} IST (Lunch {OFFICE_CONFIG.lunchBreakShort})
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-5xl flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-[#625D6B]">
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
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F0E7F8] text-[#54258B] ring-1 ring-[#E7DFEF]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#291448]">
                Check Your Email
              </h3>
              <p className="mt-1.5 text-sm text-[#625D6B] leading-relaxed">
                If an account is registered for{' '}
                <span className="font-semibold text-[#291448]">{submittedEmail}</span>,
                we have sent a password recovery link. Open the link from your inbox to
                set a new password.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForgotPasswordModal}
              className="w-full rounded-xl bg-[#54258B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#452071] active:bg-[#391B60] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/35 transition-all"
            >
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
            {resetError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FF6B62]/45 bg-[#FFF5F4] px-3.5 py-2.5 text-xs text-[#242033]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B62]" />
                <p className="font-medium leading-relaxed text-[#242033]">{resetError}</p>
              </div>
            )}

            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-semibold uppercase tracking-wider text-[#625D6B]"
              >
                Registered Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A77AD5]" />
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
                  className="w-full rounded-xl border border-[#E7DFEF] bg-white py-2.5 pl-10 pr-3.5 text-sm font-medium text-[#242033] placeholder:text-[#625D6B]/60 focus:border-[#A77AD5] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/25 disabled:bg-[#F7F4FA] disabled:text-[#625D6B]/60 transition-all"
                />
              </div>
              <p className="mt-1.5 text-xs text-[#625D6B]">
                Use the email address associated with your Supabase user account.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeForgotPasswordModal}
                disabled={isSendingReset}
                className="rounded-xl border border-[#E7DFEF] bg-white px-4 py-2.5 text-sm font-semibold text-[#242033] hover:bg-[#F7F4FA] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/20 disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSendingReset}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#54258B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#452071] active:bg-[#391B60] focus:outline-none focus:ring-4 focus:ring-[#A77AD5]/35 disabled:cursor-not-allowed disabled:opacity-60 transition-all"
              >
                {isSendingReset && <Loader2 className="h-4 w-4 animate-spin text-[#E7DFEF]" />}
                <span>{isSendingReset ? 'Sending Link...' : 'Send Reset Link'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
