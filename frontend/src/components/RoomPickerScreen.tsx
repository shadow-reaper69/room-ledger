import React, { useState } from 'react';
import { Room, User } from '../lib/types';
import { ArrowRight, Plus, Link as LinkIcon, Shield, Eye } from 'lucide-react';
import { extractInviteCode } from './CreateRoomModal';

interface RoomPickerScreenProps {
  rooms: Room[];
  user: User;
  onSelectRoom: (room: Room) => void;
  onCreateNew: () => void;
  onEnterInviteCode: (code: string) => void;
  onLogout: () => void;
}

export const RoomPickerScreen: React.FC<RoomPickerScreenProps> = ({
  rooms,
  user,
  onSelectRoom,
  onCreateNew,
  onEnterInviteCode,
  onLogout,
}) => {
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [inviteValue, setInviteValue] = useState('');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractInviteCode(inviteValue);
    if (code) {
      onEnterInviteCode(code);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] pb-safe">
      <div className="w-full max-w-sm bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-6 shadow-xs space-y-5">
        <div className="text-center">
          <h1 className="text-lg font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            Choose a Room
          </h1>
          <p className="text-xs text-[#8A8A92] mt-1">
            Signed in as {user.full_name}
          </p>
        </div>

        <div className="space-y-2.5">
          {rooms.map((r) => {
            const otherMember = r.members.find((m) => m.user_id !== user.id);
            const isManager = r.current_user_role === 'MANAGER';
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRoom(r)}
                className="w-full min-h-[56px] flex items-center justify-between gap-3 p-3.5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] hover:border-[#1F1F23] dark:hover:border-[#ECECEE] text-left transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE] truncate">
                    {r.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8A8A92] mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      {isManager ? <Shield className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {isManager ? 'Manager' : 'Checker'}
                    </span>
                    <span>·</span>
                    <span className="truncate">
                      {otherMember?.user
                        ? `With ${otherMember.user.full_name}`
                        : 'Waiting for friend'}
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8A8A92] shrink-0" />
              </button>
            );
          })}
        </div>

        {showInviteInput ? (
          <form onSubmit={handleJoinSubmit} className="space-y-2 pt-2 border-t border-[#E2E2E5] dark:border-[#2A2A2E]">
            <input
              type="text"
              inputMode="text"
              enterKeyHint="go"
              placeholder="Paste invite link or 8-char code"
              value={inviteValue}
              onChange={(e) => setInviteValue(e.target.value)}
              className="w-full min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowInviteInput(false)}
                className="flex-1 min-h-[44px] text-xs text-[#8A8A92] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium rounded-lg"
              >
                Open Invite
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E2E5] dark:border-[#2A2A2E]">
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D]"
            >
              <Plus className="w-3.5 h-3.5" />
              New Room
            </button>
            <button
              type="button"
              onClick={() => setShowInviteInput(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D]"
            >
              <LinkIcon className="w-3.5 h-3.5" />
              Use Invite
            </button>
          </div>
        )}

        <div className="text-center">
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
