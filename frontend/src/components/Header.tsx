import React from 'react';
import { Room, BalanceSummary, User } from '../lib/types';
import { formatPaiseToINR } from '../lib/formatters';
import { UserPlus, LogOut, Sun, Moon, Shield, Eye } from 'lucide-react';

interface HeaderProps {
  room: Room | null;
  balance: BalanceSummary | null;
  user: User | null;
  onOpenInvite: () => void;
  onLogout: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  room,
  balance,
  user,
  onOpenInvite,
  onLogout,
  theme,
  onToggleTheme,
}) => {
  if (!room) return null;

  const isManager = room.current_user_role === 'MANAGER';
  const otherMember = room.members.find((m) => m.user_id !== user?.id);

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#1F1F23]/95 backdrop-blur-xs border-b border-[#E2E2E5] dark:border-[#2A2A2E] px-4 py-3 sm:py-4 transition-colors">
      <div className="max-w-2xl mx-auto flex flex-col gap-3">
        {/* Top row: Room title, roles, theme & logout */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-[#1F1F23] dark:text-[#ECECEE] tracking-tight">
              {room.name}
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium tracking-wide uppercase px-2 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] dark:text-[#A7A7AE]">
              {isManager ? (
                <>
                  <Shield className="w-3 h-3 text-[#1F1F23] dark:text-[#ECECEE]" />
                  Manager
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3 text-[#8A8A92]" />
                  Checker
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            {isManager && room.members.length < 2 && (
              <button
                onClick={onOpenInvite}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
                title="Invite friend (72h single-use link)"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Invite Friend</span>
              </button>
            )}

            <button
              onClick={onToggleTheme}
              className="p-1.5 rounded-lg text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
              title="Toggle dark/light mode"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={onLogout}
              className="p-1.5 rounded-lg text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Balance row: dynamic server-computed balance & monthly in/out line */}
        <div className="flex items-baseline justify-between pt-1">
          <div>
            <div className="text-[12px] font-medium text-[#8A8A92] dark:text-[#8A8A92] mb-0.5">
              Current Balance
            </div>
            <div className="text-2xl sm:text-3xl font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE] tracking-tight">
              {balance ? formatPaiseToINR(balance.current_balance_paise) : '₹0.00'}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-[#8A8A92] mb-0.5">
              This month
            </div>
            <div className="text-xs sm:text-sm tabular-nums text-[#4A4A50] dark:text-[#A7A7AE]">
              <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                {balance ? formatPaiseToINR(balance.this_month_income_paise, true) : '₹0.00'}
              </span>
              {' in  ·  '}
              <span className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">
                {balance ? formatPaiseToINR(balance.this_month_expense_paise, false) : '₹0.00'}
              </span>
              {' out'}
            </div>
          </div>
        </div>

        {/* Friend presence / room pair status */}
        <div className="text-[11px] text-[#8A8A92] flex items-center justify-between border-t border-[#E2E2E5]/60 dark:border-[#2A2A2E]/60 pt-2">
          <span>
            {otherMember?.user ? (
              <>Shared with <strong className="font-medium text-[#4A4A50] dark:text-[#C2C2C8]">{otherMember.user.full_name}</strong> ({otherMember.role.toLowerCase()})</>
            ) : (
              <span className="italic">Waiting for your friend to join through invite</span>
            )}
          </span>
          <span className="hidden sm:inline text-[#A7A7AE]">"Shared money, shared clarity."</span>
        </div>
      </div>
    </header>
  );
};
