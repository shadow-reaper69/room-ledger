import React, { useMemo } from 'react';
import { Entry, Category, RoomRole, EntryStatus } from '../lib/types';
import { formatPaiseToINR, formatDateLabel } from '../lib/formatters';
import { Plus, Search, Paperclip, HelpCircle, Check, Sparkles, Filter } from 'lucide-react';

interface EntriesViewProps {
  entries: Entry[];
  categories: Category[];
  userRole: RoomRole;
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategory: string;
  onCategoryChange: (val: string) => void;
  selectedStatus: string;
  onStatusChange: (val: string) => void;
  selectedMonth: string;
  onMonthChange: (val: string) => void;
  onSelectEntry: (entry: Entry) => void;
  onOpenAddEntry: () => void;
  loading: boolean;
}

export const EntriesView: React.FC<EntriesViewProps> = ({
  entries,
  categories,
  userRole,
  search,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedStatus,
  onStatusChange,
  selectedMonth,
  onMonthChange,
  onSelectEntry,
  onOpenAddEntry,
  loading,
}) => {
  const isManager = userRole === 'MANAGER';

  // Group entries by day
  const groupedEntries = useMemo(() => {
    const groups: { [dateStr: string]: Entry[] } = {};
    for (const entry of entries) {
      if (!groups[entry.entry_date]) {
        groups[entry.entry_date] = [];
      }
      groups[entry.entry_date].push(entry);
    }
    return groups;
  }, [entries]);

  const dates = Object.keys(groupedEntries).sort((a, b) => b.localeCompare(a));

  const renderStatusBadge = (entry: Entry) => {
    if (entry.versions_count > 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] bg-[#F7F7F8] dark:bg-[#28282D]">
          Edited
        </span>
      );
    }

    switch (entry.status) {
      case 'NEW':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE] font-medium">
            <Sparkles className="w-2.5 h-2.5" />
            New
          </span>
        );
      case 'SEEN':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded text-[#8A8A92] border border-transparent">
            <Check className="w-2.5 h-2.5" />
            Seen
          </span>
        );
      case 'QUESTION':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-[#1F1F23] dark:border-[#ECECEE] text-[#1F1F23] dark:text-[#ECECEE] font-medium">
            <HelpCircle className="w-2.5 h-2.5" />
            Question
          </span>
        );
      case 'ANSWERED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#4A4A50] dark:text-[#A7A7AE]">
            Answered
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex-1 pb-24">
      {/* Search & Filter Bar */}
      <div className="bg-white dark:bg-[#1F1F23] border-b border-[#E2E2E5] dark:border-[#2A2A2E] px-4 py-3 sticky top-[138px] z-20">
        <div className="max-w-2xl mx-auto flex flex-col gap-2.5">
          {/* Search box & Add entry button for manager */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8A8A92]" />
              <input
                type="text"
                placeholder="Search entries or notes..."
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg pl-9 pr-3 py-1.5 text-xs sm:text-sm text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE] transition-colors"
              />
            </div>

            {isManager && (
              <button
                onClick={onOpenAddEntry}
                className="hidden sm:inline-flex items-center gap-1.5 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium px-3 py-2 rounded-lg hover:opacity-90 transition-opacity"
              >
                <Plus className="w-4 h-4" />
                Add Entry
              </button>
            )}
          </div>

          {/* Quick Filter pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 text-xs text-[#8A8A92]">
            <Filter className="w-3.5 h-3.5 shrink-0" />

            {/* Category Dropdown */}
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="bg-transparent border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-2 py-1 text-xs text-[#4A4A50] dark:text-[#C2C2C8] focus:outline-hidden"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Status Dropdown */}
            <select
              value={selectedStatus}
              onChange={(e) => onStatusChange(e.target.value)}
              className="bg-transparent border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-2 py-1 text-xs text-[#4A4A50] dark:text-[#C2C2C8] focus:outline-hidden"
            >
              <option value="">All Statuses</option>
              <option value="NEW">New</option>
              <option value="SEEN">Seen</option>
              <option value="QUESTION">Question</option>
              <option value="ANSWERED">Answered</option>
            </select>

            {/* Month Filter */}
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => onMonthChange(e.target.value)}
              className="bg-transparent border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-2 py-0.5 text-xs text-[#4A4A50] dark:text-[#C2C2C8] focus:outline-hidden"
            />

            {(search || selectedCategory || selectedStatus || selectedMonth) && (
              <button
                onClick={() => {
                  onSearchChange('');
                  onCategoryChange('');
                  onStatusChange('');
                  onMonthChange('');
                }}
                className="text-[11px] underline text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-2xl mx-auto px-4 py-4">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#8A8A92] flex flex-col items-center justify-center gap-2">
            <div className="w-5 h-5 border-2 border-[#E2E2E5] dark:border-[#2A2A2E] border-t-[#1F1F23] dark:border-t-[#ECECEE] rounded-full animate-spin" />
            Loading entries...
          </div>
        ) : dates.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#8A8A92] border border-dashed border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg p-8 my-6">
            <p className="text-sm font-medium text-[#1F1F23] dark:text-[#ECECEE] mb-1">
              No entries found
            </p>
            <p className="max-w-xs mx-auto text-[#8A8A92] mb-4">
              {search || selectedCategory || selectedStatus || selectedMonth
                ? 'Try adjusting your search filters to find what you need.'
                : isManager
                ? 'Record your first expense or income to start keeping track together.'
                : 'Waiting for your friend to add the first expense or income.'}
            </p>
            {isManager && (
              <button
                onClick={onOpenAddEntry}
                className="inline-flex items-center gap-1.5 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium px-3.5 py-2 rounded-lg hover:opacity-90 transition-opacity"
              >
                <Plus className="w-4 h-4" />
                Add First Entry
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {dates.map((dateStr) => {
              const dayEntries = groupedEntries[dateStr];
              return (
                <div key={dateStr} className="space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[#8A8A92] px-1">
                    {formatDateLabel(dateStr)}
                  </div>

                  <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg divide-y divide-[#E2E2E5]/70 dark:divide-[#2A2A2E]/70 overflow-hidden">
                    {dayEntries.map((entry) => {
                      const isIncome = entry.entry_type === 'INCOME';
                      return (
                        <div
                          key={entry.id}
                          onClick={() => onSelectEntry(entry)}
                          role="button"
                          tabIndex={0}
                          className="flex items-center justify-between p-3 sm:px-4 hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors cursor-pointer group"
                        >
                          <div className="flex items-start gap-3 min-w-0 pr-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs sm:text-sm font-medium text-[#1F1F23] dark:text-[#ECECEE] truncate">
                                  {entry.description}
                                </span>
                                {entry.receipts.length > 0 && (
                                  <Paperclip className="w-3 h-3 text-[#8A8A92] shrink-0" />
                                )}
                              </div>

                              <div className="flex items-center gap-2 mt-0.5">
                                {entry.category && (
                                  <span className="text-[11px] text-[#8A8A92] truncate">
                                    {entry.category.name}
                                  </span>
                                )}
                                {entry.notes && (
                                  <>
                                    <span className="text-[11px] text-[#A7A7AE]">·</span>
                                    <span className="text-[11px] text-[#8A8A92] truncate max-w-[140px] sm:max-w-[200px]">
                                      {entry.notes}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0 pl-2">
                            <span
                              className={`text-xs sm:text-sm font-semibold tabular-nums ${
                                isIncome
                                  ? 'text-[#1F1F23] dark:text-[#ECECEE]'
                                  : 'text-[#4A4A50] dark:text-[#C2C2C8]'
                              }`}
                            >
                              {isIncome ? '+' : '−'}
                              {formatPaiseToINR(entry.amount_paise)}
                            </span>

                            {renderStatusBadge(entry)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Action Button for Mobile (Manager only) */}
      {isManager && (
        <button
          onClick={onOpenAddEntry}
          className="sm:hidden fixed right-5 bottom-20 z-40 w-12 h-12 rounded-full bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] shadow-md flex items-center justify-center hover:opacity-90 active:scale-95 transition-all"
          aria-label="Add Entry"
        >
          <Plus className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};
