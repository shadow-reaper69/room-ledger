import React, { useState } from 'react';
import { api } from '../lib/api';
import { RoomInvite } from '../lib/types';
import { X, Copy, Check, Link as LinkIcon, AlertCircle } from 'lucide-react';

interface InviteModalProps {
  roomId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const InviteModal: React.FC<InviteModalProps> = ({
  roomId,
  isOpen,
  onClose,
}) => {
  const [invite, setInvite] = useState<RoomInvite | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGenerateInvite = async () => {
    setLoading(true);
    setError(null);
    try {
      const inv = await api.createInvite(roomId);
      setInvite(inv);
    } catch (err: any) {
      setError(err.message || 'Failed to create invite link');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!invite) return;
    const fullUrl = `${window.location.origin}${invite.invite_url}`;
    navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl w-full max-w-sm overflow-hidden shadow-xl p-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E2E5] dark:border-[#2A2A2E]">
          <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            Invite your friend
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-4">
          <p className="text-xs text-[#8A8A92]">
            A Room is strictly private between exactly two people. This link is <strong>single-use</strong> and expires in <strong>72 hours</strong>.
          </p>

          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!invite ? (
            <button
              onClick={handleGenerateInvite}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              <LinkIcon className="w-3.5 h-3.5" />
              {loading ? 'Generating link...' : 'Generate 72h Invite Link'}
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs">
                <span className="truncate text-[#1F1F23] dark:text-[#ECECEE] flex-1 font-mono text-[11px]">
                  {window.location.origin}{invite.invite_url}
                </span>
                <button
                  onClick={copyToClipboard}
                  className="p-1.5 rounded-md hover:bg-white dark:hover:bg-[#1F1F23] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] transition-colors"
                  title="Copy link"
                >
                  {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <p className="text-[11px] text-center text-[#8A8A92]">
                {copied ? 'Copied to clipboard!' : 'Send this link to your friend to join as Checker.'}
              </p>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[#E2E2E5] dark:border-[#2A2A2E] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium bg-[#F7F7F8] dark:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
