import React from 'react';
import { LayoutList, Image, MoreHorizontal } from 'lucide-react';

export type ActiveTab = 'timeline' | 'media' | 'more';

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  unreadCount?: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onTabChange,
  unreadCount = 0,
}) => {
  const navItems = [
    { id: 'timeline' as const, label: 'Timeline', icon: LayoutList, badge: unreadCount },
    { id: 'media' as const, label: 'Media', icon: Image },
    { id: 'more' as const, label: 'More', icon: MoreHorizontal },
  ];

  return (
    <>
      {/* Mobile Bottom Tab Bar with safe-area padding and >=44px touch targets */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#1F1F23]/95 backdrop-blur-xs border-t border-[#E2E2E5] dark:border-[#2A2A2E] px-2 pt-1 pb-safe flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`min-h-[48px] min-w-[64px] flex flex-col items-center justify-center gap-0.5 px-4 rounded-lg relative transition-colors ${
                isActive
                  ? 'text-[#1F1F23] dark:text-[#ECECEE]'
                  : 'text-[#8A8A92] hover:text-[#4A4A50] dark:hover:text-[#A7A7AE]'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.2px]' : 'stroke-[1.8px]'}`} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#1F1F23] dark:bg-[#ECECEE]" />
                ) : null}
              </div>
              <span className={`text-[10px] ${isActive ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Desktop Centered Sub-Nav pill bar */}
      <div className="hidden sm:block border-b border-[#E2E2E5] dark:border-[#2A2A2E] bg-white dark:bg-[#1F1F23]">
        <div className="max-w-2xl mx-auto flex items-center gap-1 px-4 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`min-h-[40px] flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs transition-colors ${
                  isActive
                    ? 'bg-[#F7F7F8] dark:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] font-medium'
                    : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] font-semibold">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
