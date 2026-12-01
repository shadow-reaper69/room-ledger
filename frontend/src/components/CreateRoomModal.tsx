import React, { useState } from 'react';
import { api } from '../lib/api';
import { Room } from '../lib/types';
import { AlertCircle } from 'lucide-react';

interface CreateRoomModalProps {
  onRoomCreated: (room: Room) => void;
  onEnterInviteCode: (code: string) => void;
  onLogout: () => void;
}

export function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  const urlMatch = trimmed.match(/\/join\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) return urlMatch[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  onRoomCreated,
  onEnterInviteCode,
  onLogout,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [openingRupees, setOpeningRupees] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter a room name');
      return;
    }

    const opRupees = parseFloat(openingRupees || '0');
    const openingPaise = Math.round((isNaN(opRupees) ? 0 : opRupees) * 100);

    setLoading(true);
    try {
      const room = await api.createRoom({
        name: name.trim(),
        opening_balance_paise: openingPaise,
      });
      onRoomCreated(room);
    } catch (err: any) {
      setError(err.message || 'Failed to create room');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = extractInviteCode(inviteInput);
    if (!code) {
      setError('Please paste an invite link or enter an invite code');
      return;
    }
    onEnterInviteCode(code);
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] pb-safe">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="grid grid-cols-2 p-1 mb-5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E]">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError(null);
            }}
            className={`min-h-[40px] text-xs font-medium rounded-md transition-colors px-2 ${
              mode === 'create'
                ? 'bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] shadow-xs'
                : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
            }`}
          >
            Create your Room
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError(null);
            }}
            className={`min-h-[40px] text-xs font-medium rounded-md transition-colors px-2 ${
              mode === 'join'
                ? 'bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] shadow-xs'
                : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
            }`}
          >
            I have an invite
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-2.5 mb-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'create' ? (
          <>
            <div className="text-center mb-5">
              <h1 className="text-lg font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Create your Room
              </h1>
              <p className="text-xs text-[#8A8A92] mt-1">
                A private shared space for exactly you and one friend.
              </p>
            </div>

            <form onSubmit={handleSubmitCreate} className="space-y-4">
              <div>
                <label htmlFor="room-name" className="block text-xs font-medium text-[#8A8A92] mb-1">
                  Room Name
                </label>
                <input
                  id="room-name"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  enterKeyHint="next"
                  placeholder="e.g. Goa Trip, Flat 402"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
                />
              </div>

              <div>
                <label htmlFor="opening-bal" className="block text-xs font-medium text-[#8A8A92] mb-1">
                  Opening Balance (₹, optional)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#8A8A92]">
                    ₹
                  </span>
                  <input
                    id="opening-bal"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    enterKeyHint="done"
                    placeholder="0.00"
                    value={openingRupees}
                    onChange={(e) => setOpeningRupees(e.target.value)}
                    className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg pl-7 pr-3 py-2 text-base tabular-nums text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
                  />
                </div>
                <p className="text-[11px] text-[#8A8A92] mt-1">
                  Any initial pool or starting cash in hand.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {loading ? 'Creating...' : 'Open Room'}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="text-center mb-5">
              <h1 className="text-lg font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Join a Room
              </h1>
              <p className="text-xs text-[#8A8A92] mt-1">
                Paste your friend's invite link or enter the 8-character code.
              </p>
            </div>

            <form onSubmit={handleSubmitInvite} className="space-y-4">
              <div>
                <label htmlFor="invite-code-input" className="block text-xs font-medium text-[#8A8A92] mb-1">
                  Invite Link or Code
                </label>
                <input
                  id="invite-code-input"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  enterKeyHint="go"
                  placeholder="https://.../join/ABCD1234 or ABCD1234"
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-sm font-medium py-2.5 rounded-lg hover:opacity-90 transition-opacity"
              >
                Continue to Invite
              </button>
            </form>
          </>
        )}

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] px-3 text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
};
