import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { InviteDetails, User, Room } from '../lib/types';
import { Users, AlertCircle, CheckCircle } from 'lucide-react';

interface JoinInviteScreenProps {
  inviteCode: string;
  user: User | null;
  onJoined: (room: Room) => void;
  onRequestAuth: () => void;
}

export const JoinInviteScreen: React.FC<JoinInviteScreenProps> = ({
  inviteCode,
  user,
  onJoined,
  onRequestAuth,
}) => {
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadInvite() {
      try {
        const d = await api.checkInvite(inviteCode);
        setDetails(d);
      } catch (err: any) {
        setError(err.message || 'Invalid or expired invite link');
      } finally {
        setLoading(false);
      }
    }
    loadInvite();
  }, [inviteCode]);

  const handleJoin = async () => {
    if (!user) {
      onRequestAuth();
      return;
    }

    setJoining(true);
    setError(null);
    try {
      const room = await api.joinRoom(inviteCode);
      onJoined(room);
    } catch (err: any) {
      setError(err.message || 'Failed to join room');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] text-xs text-[#8A8A92]">
        Verifying private invite...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618]">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 sm:p-8 shadow-xs text-center">
        <div className="w-10 h-10 rounded-full bg-[#F7F7F8] dark:bg-[#28282D] border border-[#E2E2E5] dark:border-[#2A2A2E] flex items-center justify-center mx-auto mb-4">
          <Users className="w-5 h-5 text-[#1F1F23] dark:text-[#ECECEE]" />
        </div>

        <h1 className="text-lg font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
          You're invited to join
        </h1>

        {details && (
          <div className="my-4 p-3 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E]">
            <p className="text-sm font-medium text-[#1F1F23] dark:text-[#ECECEE]">
              {details.room_name}
            </p>
            <p className="text-xs text-[#8A8A92] mt-0.5">
              Invited by <strong className="text-[#4A4A50] dark:text-[#C2C2C8]">{details.inviter_name}</strong> as <strong>Checker</strong>
            </p>
          </div>
        )}

        <p className="text-xs text-[#8A8A92] mb-5">
          As a Checker, you can see all expenses, receipts, dynamic balances, ask questions, and chat.
        </p>

        {error && (
          <div className="flex items-center gap-2 p-2.5 mb-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400 text-left">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {details?.is_valid ? (
          <button
            onClick={handleJoin}
            disabled={joining}
            className="w-full bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs sm:text-sm font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {joining
              ? 'Joining...'
              : user
              ? 'Accept & Enter Room'
              : 'Sign in to Accept'}
          </button>
        ) : (
          <p className="text-xs text-red-600 dark:text-red-400">
            This invite link is invalid or has expired.
          </p>
        )}
      </div>
    </div>
  );
};
