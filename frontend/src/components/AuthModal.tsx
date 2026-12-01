import React, { useState } from 'react';
import { api } from '../lib/api';
import { User } from '../lib/types';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [showForgotInfo, setShowForgotInfo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let user: User;
      if (isRegister) {
        user = await api.register({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
        });
      } else {
        user = await api.login({
          email: email.trim(),
          password,
        });
      }
      onSuccess(user);
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] pb-safe">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="text-center mb-6">
          <h1 className="text-xl font-semibold text-[#1F1F23] dark:text-[#ECECEE] tracking-tight">
            Room
          </h1>
          <p className="text-xs text-[#8A8A92] mt-1">
            Shared money, shared clarity.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-2.5 mb-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isRegister && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#8A8A92] mb-1">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                inputMode="text"
                autoComplete="name"
                enterKeyHint="next"
                placeholder="Alex Morgan"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#8A8A92] mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              enterKeyHint="next"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#8A8A92]">
                Password
              </label>
              {!isRegister && (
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
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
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

          {!isRegister && showForgotInfo && (
            <div className="p-2.5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-[11px] text-[#8A8A92] leading-relaxed">
              Room does not send automated recovery emails. Please contact your host administrator for a password reset, or register a new account.
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] mt-2 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {loading ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError(null);
              setShowForgotInfo(false);
            }}
            className="min-h-[44px] px-2 text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] transition-colors"
          >
            {isRegister
              ? 'Already have an account? Sign in'
              : "Don't have an account? Register"}
          </button>
        </div>
      </div>
    </div>
  );
};
