import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import { RoomInvite } from '../lib/types';
import { X, Copy, Check, Share2, RefreshCw, AlertCircle } from 'lucide-react';

interface InviteModalProps {
  roomId: string;
  roomName?: string;
  isOpen: boolean;
  onClose: () => void;
}

export const InviteModal: React.FC<InviteModalProps> = ({
  roomId,
  roomName,
  isOpen,
  onClose,
}) => {
  const [invite, setInvite] = useState<RoomInvite | null>(null);
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrCreateInvite = useCallback(async (regenerate = false) => {
    if (regenerate) {
      setRegenerating(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const inv = await api.createInvite(roomId, regenerate);
      setInvite(inv);
    } catch (err: any) {
      setError(err.message || 'Failed to load invite link');
    } finally {
      setLoading(false);
      setRegenerating(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (isOpen) {
      fetchOrCreateInvite(false);
    }
  }, [isOpen, fetchOrCreateInvite]);

  if (!isOpen) return null;

  const fullUrl = invite ? `${window.location.origin}${invite.invite_url}` : '';
  const expiryText = invite
    ? new Date(invite.expires_at).toLocaleString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const copyLink = () => {
    if (!invite) return;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const copyCode = () => {
    if (!invite) return;
    navigator.clipboard.writeText(invite.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShare = async () => {
    if (!invite) return;
    const text = `Join my private Room${roomName ? ` "${roomName}"` : ''} on Room:\n${fullUrl}\nInvite code: ${invite.invite_code}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: roomName ? `Join ${roomName} on Room` : 'Join my Room',
          text: `Join my private Room as Checker (code: ${invite.invite_code})`,
          url: fullUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    // WhatsApp fallback
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl w-full max-w-sm overflow-hidden shadow-xl p-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E2E5] dark:border-[#2A2A2E]">
          <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            Invite your friend
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-md text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-4">
          <p className="text-xs text-[#8A8A92] leading-relaxed">
            A Room is strictly private between two people. This invite is single-use and grants Checker access.
          </p>

          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-6 text-center text-xs text-[#8A8A92]">
              Preparing invite link...
            </div>
          ) : invite ? (
            <div className="space-y-3.5">
              {/* 8-character code display */}
              <div className="p-3 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-[#8A8A92]">8-character code</div>
                  <div className="font-mono text-base font-semibold tracking-widest text-[#1F1F23] dark:text-[#ECECEE] mt-0.5">
                    {invite.invite_code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyCode}
                  className="min-h-[44px] px-3 rounded-md text-xs font-medium border border-[#E2E2E5] dark:border-[#2A2A2E] bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#EFEFF1] dark:hover:bg-[#28282D] transition-colors"
                >
                  {copiedCode ? 'Copied' : 'Copy code'}
                </button>
              </div>

              {/* Invite Link box */}
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs">
                <span className="truncate text-[#4A4A50] dark:text-[#C2C2C8] flex-1 font-mono text-[11px]">
                  {fullUrl}
                </span>
              </div>

              {/* Primary actions: Share + Copy Link */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium rounded-lg hover:opacity-90 transition-opacity"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={copyLink}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 border border-[#E2E2E5] dark:border-[#2A2A2E] bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] text-xs font-medium rounded-lg hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copied!' : 'Copy link'}
                </button>
              </div>

              {/* Expiry + Regenerate */}
              <div className="flex items-center justify-between pt-1 text-[11px] text-[#8A8A92]">
                <span>Expires {expiryText}</span>
                <button
                  type="button"
                  onClick={() => fetchOrCreateInvite(true)}
                  disabled={regenerating}
                  className="min-h-[44px] px-2 inline-flex items-center gap-1 text-[#4A4A50] dark:text-[#C2C2C8] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${regenerating ? 'animate-spin' : ''}`} />
                  {regenerating ? 'Regenerating...' : 'Regenerate'}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="pt-3 border-t border-[#E2E2E5] dark:border-[#2A2A2E] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-1.5 text-xs font-medium bg-[#F7F7F8] dark:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
