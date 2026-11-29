import React, { useState } from 'react';
import { api } from '../lib/api';
import { User } from '../lib/types';
import { AlertCircle } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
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
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618]">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="text-center mb-6">
          <h1 className="text-xl font-semibold text-[#1F1F23] dark:text-[#ECECEE] tracking-tight">
            Room
          </h1>
          <p className="text-xs text-[#8A8A92] mt-1">
            "Shared money, shared clarity."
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
              <label className="block text-xs font-medium text-[#8A8A92] mb-1">
                Full Name
              </label>
              <input
                type="text"
                placeholder="Alex Morgan"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Email
            </label>
            <input
              type="email"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Password
            </label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs sm:text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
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
            }}
            className="text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] transition-colors"
          >
            {isRegister
              ? 'Already have an account? Sign in'
              : "Don't have an account? Register"}
          </button>
        </div>

        {!isRegister && (
          <div className="mt-6 pt-4 border-t border-[#E2E2E5] dark:border-[#2A2A2E] text-center">
            <p className="text-[11px] text-[#8A8A92] mb-2 font-medium">Quick Demo Accounts</p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => {
                  setEmail('alex@room.app');
                  setPassword('Password123!');
                }}
                className="px-2.5 py-1 text-[11px] rounded bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#4A4A50] dark:text-[#ECECEE] hover:border-[#1F1F23] dark:hover:border-[#ECECEE] transition-colors cursor-pointer"
              >
                Alex (Manager)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('sam@room.app');
                  setPassword('Password123!');
                }}
                className="px-2.5 py-1 text-[11px] rounded bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#4A4A50] dark:text-[#ECECEE] hover:border-[#1F1F23] dark:hover:border-[#ECECEE] transition-colors cursor-pointer"
              >
                Sam (Checker)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
