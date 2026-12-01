import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { InviteDetails, User, Room } from '../lib/types';
import { Users, AlertCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react';

interface JoinInviteScreenProps {
  inviteCode: string;
  user: User | null;
  onAuthSuccess: (user: User) => void;
  onJoined: (room: Room) => void;
  onCancel: () => void;
  onLogout: () => Promise<void>;
}

export const JoinInviteScreen: React.FC<JoinInviteScreenProps> = ({
  inviteCode,
  user,
  onAuthSuccess,
  onJoined,
  onCancel,
  onLogout,
}) => {
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline auth tabs (default Register)
  const [authTab, setAuthTab] = useState<'register' | 'signin'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotInfo, setShowForgotInfo] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadInvite() {
      setLoading(true);
      setError(null);
      try {
        const d = await api.checkInvite(inviteCode);
        if (active) setDetails(d);
      } catch (err: any) {
        if (active) setError(err.message || 'Invalid or expired invite link');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInvite();
    return () => {
      active = false;
    };
  }, [inviteCode]);

  const handleLoggedInJoin = async () => {
    setJoining(true);
    setError(null);
    try {
      const joinedRoom = await api.joinRoom(inviteCode);
      onJoined(joinedRoom);
    } catch (err: any) {
      setError(err.message || 'Failed to join room');
    } finally {
      setJoining(false);
    }
  };

  const handleAuthAndJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setJoining(true);

    try {
      let authedUser: User;
      if (authTab === 'register') {
        authedUser = await api.register({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
        });
      } else {
        authedUser = await api.login({
          email: email.trim(),
          password,
        });
      }
      onAuthSuccess(authedUser);

      // Automatically join the room right after authentication
      const joinedRoom = await api.joinRoom(inviteCode);
      onJoined(joinedRoom);
    } catch (err: any) {
      setError(err.message || 'Could not complete join');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] text-xs text-[#8A8A92]">
        Verifying private invite...
      </div>
    );
  }

  const expiryText = details?.expires_at
    ? new Date(details.expires_at).toLocaleString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] pb-safe">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 sm:p-7 shadow-xs">
        <div className="text-center">
          <div className="w-10 h-10 rounded-full bg-[#F7F7F8] dark:bg-[#28282D] border border-[#E2E2E5] dark:border-[#2A2A2E] flex items-center justify-center mx-auto mb-3.5">
            <Users className="w-5 h-5 text-[#1F1F23] dark:text-[#ECECEE]" />
          </div>

          <h1 className="text-lg font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            You're invited to join
          </h1>

          {details && (
            <div className="my-4 p-3.5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-left">
              <p className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                {details.room_name}
              </p>
              <p className="text-xs text-[#8A8A92] mt-1">
                Invited by{' '}
                <strong className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">
                  {details.inviter_name}
                </strong>{' '}
                as <strong className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">Checker</strong>
              </p>
              {expiryText && details.is_valid && (
                <p className="text-[11px] text-[#8A8A92] mt-1">
                  Invite code <span className="font-mono">{inviteCode.toUpperCase()}</span> · Expires {expiryText}
                </p>
              )}
            </div>
          )}

          {details?.is_valid && (
            <p className="text-xs text-[#8A8A92] mb-5 leading-relaxed">
              As Checker, you can view all entries, receipts, and balances, ask questions, and chat privately.
            </p>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 p-2.5 mb-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!details || !details.is_valid ? (
          <div className="space-y-4 text-center">
            {details?.reason && (
              <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg p-3">
                {details.reason}
              </p>
            )}
            <button
              type="button"
              onClick={onCancel}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#F7F7F8] dark:bg-[#28282D] border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs font-medium text-[#1F1F23] dark:text-[#ECECEE] rounded-lg hover:opacity-90"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Room
            </button>
          </div>
        ) : user ? (
          <div className="space-y-3">
            <div className="text-xs text-center text-[#8A8A92]">
              Signed in as <strong className="text-[#1F1F23] dark:text-[#ECECEE]">{user.full_name}</strong> ({user.email})
            </div>

            <button
              type="button"
              onClick={handleLoggedInJoin}
              disabled={joining}
              className="w-full min-h-[44px] bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {joining ? 'Joining...' : 'Join room'}
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] px-2 text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[44px] px-2 text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
              >
                Use another account
              </button>
            </div>
          </div>
        ) : (
          <div>
            {/* Inline Register / Sign in tabs (Register default) */}
            <div className="grid grid-cols-2 p-1 mb-4 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setError(null);
                  setShowForgotInfo(false);
                }}
                className={`min-h-[38px] text-xs font-medium rounded-md transition-colors ${
                  authTab === 'register'
                    ? 'bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] shadow-xs'
                    : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setError(null);
                }}
                className={`min-h-[38px] text-xs font-medium rounded-md transition-colors ${
                  authTab === 'signin'
                    ? 'bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] shadow-xs'
                    : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
                }`}
              >
                Sign in
              </button>
            </div>

            <form onSubmit={handleAuthAndJoin} className="space-y-3">
              {authTab === 'register' && (
                <div>
                  <label htmlFor="join-name" className="block text-xs font-medium text-[#8A8A92] mb-1">
                    Full Name
                  </label>
                  <input
                    id="join-name"
                    type="text"
                    inputMode="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    placeholder="Ravi Kumar"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="join-email" className="block text-xs font-medium text-[#8A8A92] mb-1">
                  Email
                </label>
                <input
                  id="join-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  enterKeyHint="next"
                  placeholder="ravi@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="join-password" className="block text-xs font-medium text-[#8A8A92]">
                    Password
                  </label>
                  {authTab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => setShowForgotInfo((v) => !v)}
                      className="text-[11px] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="join-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                    enterKeyHint="done"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg pl-3 pr-11 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authTab === 'signin' && showForgotInfo && (
                <div className="p-2.5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-[11px] text-[#8A8A92] leading-relaxed">
                  Room does not send automated recovery emails. Please contact your host administrator, or switch to Register to create a new account.
                </div>
              )}

              <button
                type="submit"
                disabled={joining}
                className="w-full min-h-[44px] mt-1 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {joining
                  ? 'Joining room...'
                  : authTab === 'register'
                  ? 'Create Account & Join'
                  : 'Sign In & Join'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
