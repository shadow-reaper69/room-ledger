import React, { useState, useEffect } from 'react';
import {
  MonthlyReportItem, CategorySpendingItem, ActivityEvent, Notification, Room
} from '../lib/types';
import { api } from '../lib/api';
import { formatPaiseToINR } from '../lib/formatters';
import {
  BarChart3, Download, Activity, Bell, FileSpreadsheet, ArrowUpRight, ArrowDownLeft
} from 'lucide-react';

interface MoreViewProps {
  roomId: string;
  room: Room;
}

export const MoreView: React.FC<MoreViewProps> = ({ roomId, room }) => {
  const [activeSubTab, setActiveSubTab] = useState<'reports' | 'activity' | 'notifications'>('reports');
  const [monthly, setMonthly] = useState<MonthlyReportItem[]>([]);
  const [categories, setCategories] = useState<CategorySpendingItem[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [mRep, catRep, actList, notifList] = await Promise.all([
          api.getMonthlyReport(roomId),
          api.getCategorySpending(roomId),
          api.listActivity(roomId),
          api.listNotifications(roomId),
        ]);
        setMonthly(mRep);
        setCategories(catRep);
        setActivities(actList);
        setNotifications(notifList);
      } catch (err) {
        console.error('Failed to load reports & activity:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [roomId]);

  const handleExportCSV = () => {
    window.open(`/api/rooms/${roomId}/reports/export-csv`, '_blank');
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pb-8 max-w-2xl mx-auto w-full px-4 py-4 space-y-6">
      {/* Sub-navigation pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E2E5] dark:border-[#2A2A2E] pb-3">
        <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg">
          <button
            onClick={() => setActiveSubTab('reports')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              activeSubTab === 'reports'
                ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
                : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
            }`}
          >
            Reports
          </button>
          <button
            onClick={() => setActiveSubTab('activity')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              activeSubTab === 'activity'
                ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
                : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
            }`}
          >
            Activity ({activities.length})
          </button>
          <button
            onClick={() => setActiveSubTab('notifications')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              activeSubTab === 'notifications'
                ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
                : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
            }`}
          >
            Notifications ({notifications.filter((n) => !n.is_read).length})
          </button>
        </div>

        {/* CSV Export Button */}
        <button
          onClick={handleExportCSV}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] bg-white dark:bg-[#1F1F23] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-[#8A8A92]">
          Loading details...
        </div>
      ) : activeSubTab === 'reports' ? (
        <div className="space-y-6">
          {/* Spending by Category (Sorted horizontal bar list) */}
          <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Spending by Category
              </h3>
              <p className="text-xs text-[#8A8A92] mt-0.5">
                Sorted by total expense with proportions and entry counts.
              </p>
            </div>

            {categories.length === 0 ? (
              <p className="text-xs text-[#8A8A92] py-4">No expense entries recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {categories.map((cat) => (
                  <div key={cat.category_name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                        {cat.category_name}
                        <span className="text-[11px] text-[#8A8A92] font-normal ml-1.5">
                          ({cat.entries_count} {cat.entries_count === 1 ? 'entry' : 'entries'})
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[#8A8A92] text-[11px]">{cat.percentage}%</span>
                        <span className="font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE]">
                          {formatPaiseToINR(cat.amount_paise)}
                        </span>
                      </div>
                    </div>
                    {/* Clean progress bar */}
                    <div className="w-full h-1.5 bg-[#F7F7F8] dark:bg-[#161618] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1F1F23] dark:bg-[#ECECEE] rounded-full"
                        style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Monthly In vs Out Summary List */}
          <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Monthly In vs Out
              </h3>
              <p className="text-xs text-[#8A8A92] mt-0.5">
                Historical cash flow by calendar month.
              </p>
            </div>

            {monthly.length === 0 ? (
              <p className="text-xs text-[#8A8A92] py-4">No monthly data available yet.</p>
            ) : (
              <div className="divide-y divide-[#E2E2E5] dark:divide-[#2A2A2E]">
                {monthly.map((m) => {
                  const [y, mon] = m.month.split('-');
                  const monthName = new Date(parseInt(y), parseInt(mon) - 1, 1).toLocaleString('en-IN', {
                    month: 'long',
                    year: 'numeric',
                  });

                  return (
                    <div key={m.month} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE]">
                        {monthName}
                      </span>
                      <div className="flex items-center gap-4 text-right">
                        <div>
                          <div className="text-[10px] text-[#8A8A92]">In (+)</div>
                          <div className="tabular-nums font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                            {formatPaiseToINR(m.income_paise)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8A8A92]">Out (−)</div>
                          <div className="tabular-nums font-semibold text-[#4A4A50] dark:text-[#C2C2C8]">
                            {formatPaiseToINR(m.expense_paise)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8A8A92]">Net Delta</div>
                          <div
                            className={`tabular-nums font-semibold ${
                              m.net_paise >= 0
                                ? 'text-[#1F1F23] dark:text-[#ECECEE]'
                                : 'text-[#8A8A92]'
                            }`}
                          >
                            {m.net_paise >= 0 ? '+' : '−'}
                            {formatPaiseToINR(Math.abs(m.net_paise))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : activeSubTab === 'activity' ? (
        /* Activity Feed */
        <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
            Activity Feed (Audit Log)
          </h3>
          {activities.length === 0 ? (
            <p className="text-xs text-[#8A8A92] py-4">No recorded activity yet.</p>
          ) : (
            <div className="space-y-3 text-xs divide-y divide-[#E2E2E5] dark:divide-[#2A2A2E]">
              {activities.map((act) => (
                <div key={act.id} className="pt-2.5 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[#1F1F23] dark:text-[#ECECEE] font-medium">
                      {act.description}
                    </p>
                    <span className="text-[11px] text-[#8A8A92]">
                      {new Date(act.created_at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92]">
                    {act.event_type}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Notifications */
        <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
              Notifications
            </h3>
            {notifications.some((n) => !n.is_read) && (
              <button
                onClick={async () => {
                  await api.markNotificationsRead(roomId);
                  setNotifications((prev) => prev.map((x) => ({ ...x, is_read: true })));
                }}
                className="text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] underline"
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-xs text-[#8A8A92] py-4">No notifications.</p>
          ) : (
            <div className="space-y-2 text-xs divide-y divide-[#E2E2E5] dark:divide-[#2A2A2E]">
              {notifications.map((n) => (
                <div key={n.id} className="pt-2.5 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                      {n.title}
                    </span>
                    <span className="text-[11px] text-[#8A8A92]">
                      {new Date(n.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-[#4A4A50] dark:text-[#C2C2C8]">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
