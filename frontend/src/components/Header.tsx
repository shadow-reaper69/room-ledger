import React from 'react';
import { Room, BalanceSummary, User } from '../lib/types';
import { formatPaiseToINR } from '../lib/formatters';
import { UserPlus, LogOut, Sun, Moon, ArrowLeftRight } from 'lucide-react';

interface HeaderProps {
  room: Room | null;
  balance: BalanceSummary | null;
  user: User | null;
  hasMultipleRooms?: boolean;
  onSwitchRoom?: () => void;
  onOpenInvite: () => void;
  onLogout: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  room,
  balance,
  user,
  hasMultipleRooms = false,
  onSwitchRoom,
  onOpenInvite,
  onLogout,
  theme,
  onToggleTheme,
}) => {
  if (!room) return null;

  const isManager = room.current_user_role === 'MANAGER';
  const otherMember = room.members.find((m) => m.user_id !== user?.id);

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#1F1F23]/95 backdrop-blur-xs border-b border-[#E2E2E5] dark:border-[#2A2A2E] px-4 py-2.5 sm:py-3 transition-colors">
      <div className="max-w-2xl mx-auto flex flex-col gap-2">
        {/* Top row: one line with room name + "You · Manager/Checker", and actions */}
        <div className="flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-base font-semibold text-[#1F1F23] dark:text-[#ECECEE] tracking-tight truncate">
              {room.name}
            </h1>
            <span className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] dark:text-[#A7A7AE]">
              You · {isManager ? 'Manager' : 'Checker'}
            </span>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {isManager && room.members.length < 2 && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-medium px-2.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
                title="Invite friend"
              >
                <UserPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Invite</span>
              </button>
            )}

            {hasMultipleRooms && onSwitchRoom && (
              <button
                type="button"
                onClick={onSwitchRoom}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
                title="Switch room"
                aria-label="Switch room"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
              title="Toggle dark/light mode"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Balance row: dynamic server-computed balance & monthly in/out line */}
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-[#8A8A92]">
              Current Balance
            </div>
            <div className="text-xl sm:text-2xl font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE] tracking-tight">
              {balance ? formatPaiseToINR(balance.current_balance_paise) : '₹0.00'}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-[#8A8A92]">
              In / Out this month
            </div>
            <div className="text-xs sm:text-sm tabular-nums text-[#4A4A50] dark:text-[#A7A7AE]">
              <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                {balance ? formatPaiseToINR(balance.this_month_income_paise, true) : '₹0.00'}
              </span>
              {' · '}
              <span className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">
                {balance ? formatPaiseToINR(balance.this_month_expense_paise, false) : '₹0.00'}
              </span>
            </div>
          </div>
        </div>

        {otherMember?.user && (
          <div className="text-[11px] text-[#8A8A92] border-t border-[#E2E2E5]/60 dark:border-[#2A2A2E]/60 pt-1.5">
            Shared with{' '}
            <strong className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">
              {otherMember.user.full_name}
            </strong>{' '}
            ({otherMember.role.toLowerCase()})
          </div>
        )}
      </div>
    </header>
  );
};
