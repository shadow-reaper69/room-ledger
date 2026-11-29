import React, { useState } from 'react';
import { api } from '../lib/api';
import { Room } from '../lib/types';
import { AlertCircle } from 'lucide-react';

interface CreateRoomModalProps {
  onRoomCreated: (room: Room) => void;
  onLogout: () => void;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  onRoomCreated,
  onLogout,
}) => {
  const [name, setName] = useState('');
  const [openingRupees, setOpeningRupees] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter a room name');
      return;
    }

    const opRupees = parseFloat(openingRupees || '0');
    const openingPaise = Math.round(opRupees * 100);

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

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618]">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="text-center mb-6">
          <h1 className="text-lg font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            Create your Room
          </h1>
          <p className="text-xs text-[#8A8A92] mt-1">
            A private shared space for exactly you and one friend.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-2.5 mb-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Room Name
            </label>
            <input
              type="text"
              placeholder="e.g. Goa Trip, Alex & Sam Apartment"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8A8A92] mb-1">
              Opening Balance (₹, optional)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#8A8A92]">
                ₹
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={openingRupees}
                onChange={(e) => setOpeningRupees(e.target.value)}
                className="w-full bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg pl-7 pr-3 py-2 text-xs sm:text-sm tabular-nums text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE]"
              />
            </div>
            <p className="text-[11px] text-[#8A8A92] mt-1">
              Any initial pool or starting cash in hand.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs sm:text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {loading ? 'Creating...' : 'Open Room'}
          </button>
        </form>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={onLogout}
            className="text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
};
