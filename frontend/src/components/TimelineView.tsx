import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  TimelineItem, User, RoomRole, Entry, Category, MediaFile
} from '../lib/types';
import { api } from '../lib/api';
import { formatPaiseToINR, formatDateLabel } from '../lib/formatters';
import {
  Send, Image as ImageIcon, Plus, X, CornerUpLeft,
  Check, CheckCheck, HelpCircle, ArrowUpRight, ArrowDownLeft,
  Maximize2, UserPlus
} from 'lucide-react';

interface TimelineViewProps {
  roomId: string;
  user: User;
  userRole: RoomRole;
  hasFriend: boolean;
  categories: Category[];
  onOpenAddEntry: (type?: 'EXPENSE' | 'INCOME') => void;
  onOpenInvite: () => void;
  onSelectEntry: (entry: Entry) => void;
  onRefreshData: () => void;
  onRoomMemberJoined: () => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  roomId,
  user,
  userRole,
  hasFriend,
  onOpenAddEntry,
  onOpenInvite,
  onSelectEntry,
  onRefreshData,
  onRoomMemberJoined,
}) => {
  const isManager = userRole === 'MANAGER';
  const isChecker = userRole === 'CHECKER';

  const [items, setItems] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<{ created_at?: string | null; id?: string | null }>({});
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');

  // Filter chips: ALL · ENTRIES · NEEDS_REPLY
  const [filterMode, setFilterMode] = useState<'ALL' | 'ENTRIES' | 'NEEDS_REPLY'>('ALL');

  // Composer state
  const [draftText, setDraftText] = useState(() => {
    return localStorage.getItem(`room_draft_${roomId}`) || '';
  });
  const [replyToItem, setReplyToItem] = useState<TimelineItem | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [selectedAttachments, setSelectedAttachments] = useState<MediaFile[]>([]);
  const [sending, setSending] = useState(false);
  const [showManagerPlusMenu, setShowManagerPlusMenu] = useState(false);

  // Fullscreen photo viewer
  const [activePhotoViewer, setActivePhotoViewer] = useState<string | null>(null);

  // Quick Action feedback
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [quickQuestionId, setQuickQuestionId] = useState<string | null>(null);
  const [quickQuestionText, setQuickQuestionText] = useState('');

  const streamEndRef = useRef<HTMLDivElement>(null);
  const streamContainerRef = useRef<HTMLDivElement>(null);
  const lastItemIdRef = useRef<string | null>(null);
  const filterModeRef = useRef(filterMode);
  filterModeRef.current = filterMode;

  useEffect(() => {
    lastItemIdRef.current = items.length > 0 ? items[items.length - 1].id : null;
  }, [items]);

  // Save draft text
  useEffect(() => {
    localStorage.setItem(`room_draft_${roomId}`, draftText);
  }, [draftText, roomId]);

  const itemMatchesFilter = (it: TimelineItem, mode: 'ALL' | 'ENTRIES' | 'NEEDS_REPLY') => {
    if (mode === 'ENTRIES') return it.kind === 'ENTRY';
    if (mode === 'NEEDS_REPLY') return it.kind === 'ENTRY' && it.ref_entry?.status === 'QUESTION';
    return true;
  };

  // Load Initial Timeline Feed
  const loadInitialFeed = useCallback(async () => {
    setLoading(true);
    try {
      const feed = await api.getTimeline(roomId, {
        limit: 40,
        filter: filterMode,
      });
      setItems(feed.items);
      setHasMore(feed.has_more);
      setCursor({
        created_at: feed.next_cursor_created_at,
        id: feed.next_cursor_id,
      });

      api.markTimelineSeen(roomId).catch(() => {});
    } catch (err) {
      console.error('Failed to load timeline:', err);
    } finally {
      setLoading(false);
    }
  }, [roomId, filterMode]);

  useEffect(() => {
    loadInitialFeed();
  }, [loadInitialFeed]);

  // Scroll to bottom on initial load
  useEffect(() => {
    if (!loading && items.length > 0) {
      streamEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [loading]);

  // Incremental polling helper: fetches only items newer than lastItemIdRef
  const pollNewerItems = useCallback(async () => {
    try {
      const lastId = lastItemIdRef.current;
      if (!lastId) {
        const feed = await api.getTimeline(roomId, {
          limit: 40,
          filter: filterModeRef.current,
        });
        if (feed.items.length > 0) {
          setItems(feed.items);
          setHasMore(feed.has_more);
          setCursor({
            created_at: feed.next_cursor_created_at,
            id: feed.next_cursor_id,
          });
          onRefreshData();
        }
        return;
      }

      const feed = await api.getTimeline(roomId, {
        limit: 40,
        after_item_id: lastId,
        filter: filterModeRef.current,
      });
      if (feed.items.length > 0) {
        setItems((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const additions = feed.items.filter((it) => !existingIds.has(it.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
        api.markTimelineSeen(roomId).catch(() => {});
        onRefreshData();
        streamEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    } catch (err) {
      console.error('Polling newer items failed:', err);
    }
  }, [roomId, onRefreshData]);

  // Short poll on room endpoint while waiting for friend to join (even if WS drops)
  useEffect(() => {
    if (hasFriend) return;
    const timer = setInterval(() => {
      onRoomMemberJoined();
    }, 5000);
    return () => clearInterval(timer);
  }, [hasFriend, onRoomMemberJoined]);

  // Load older items when scrolling to top (Keyset pagination)
  const handleScroll = async () => {
    const el = streamContainerRef.current;
    if (!el || loadingOlder || !hasMore || !cursor.created_at || !cursor.id) return;

    if (el.scrollTop < 60) {
      setLoadingOlder(true);
      const prevScrollHeight = el.scrollHeight;

      try {
        const feed = await api.getTimeline(roomId, {
          limit: 40,
          before_created_at: cursor.created_at,
          before_id: cursor.id,
          filter: filterMode,
        });

        setItems((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const older = feed.items.filter((it) => !existingIds.has(it.id));
          return [...older, ...prev];
        });
        setHasMore(feed.has_more);
        setCursor({
          created_at: feed.next_cursor_created_at,
          id: feed.next_cursor_id,
        });

        requestAnimationFrame(() => {
          if (streamContainerRef.current) {
            const diff = streamContainerRef.current.scrollHeight - prevScrollHeight;
            streamContainerRef.current.scrollTop = diff;
          }
        });
      } catch (err) {
        console.error('Failed to load older items:', err);
      } finally {
        setLoadingOlder(false);
      }
    }
  };

  // Real-time WebSocket connection with incremental append + exponential backoff
  useEffect(() => {
    let ws: WebSocket | null = null;
    let pingInterval: any = null;
    let fallbackPoll: any = null;
    let reconnectTimeout: any = null;
    let unmounted = false;
    let attempt = 0;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/rooms/${roomId}`;

    const startFallbackPolling = () => {
      if (!fallbackPoll) {
        fallbackPoll = setInterval(pollNewerItems, 20000);
      }
    };

    const stopFallbackPolling = () => {
      if (fallbackPoll) {
        clearInterval(fallbackPoll);
        fallbackPoll = null;
      }
    };

    const scheduleReconnect = () => {
      if (unmounted) return;
      setWsStatus('reconnecting');
      startFallbackPolling();
      const delay = Math.min(15000, 1000 * Math.pow(2, attempt));
      attempt += 1;
      reconnectTimeout = setTimeout(() => {
        if (!unmounted) connect();
      }, delay);
    };

    function connect() {
      if (unmounted) return;
      try {
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          if (unmounted) return;
          attempt = 0;
          setWsStatus('connected');
          stopFallbackPolling();
          // Catch up any missed items while reconnecting
          pollNewerItems();

          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send('ping');
            }
          }, 25000);
        };

        ws.onmessage = async (e) => {
          if (e.data === 'pong') return;
          try {
            const data = JSON.parse(e.data);

            if (data.type === 'MEMBER_JOINED') {
              onRoomMemberJoined();
              if (data.item_id) {
                const newItem = await api.getTimelineItem(roomId, data.item_id);
                if (itemMatchesFilter(newItem, filterModeRef.current)) {
                  setItems((prev) =>
                    prev.some((it) => it.id === newItem.id) ? prev : [...prev, newItem]
                  );
                }
              }
              return;
            }

            if (data.type === 'READ_UPDATE') {
              if (data.user_id !== user.id) {
                const seenTimestamp = data.seen_at || new Date().toISOString();
                setItems((prev) =>
                  prev.map((it) =>
                    it.sender_id === user.id && !it.seen_at
                      ? { ...it, seen_at: seenTimestamp }
                      : it
                  )
                );
              }
              return;
            }

            if (data.type === 'TIMELINE_UPDATE') {
              if (data.item_id) {
                try {
                  const newItem = await api.getTimelineItem(roomId, data.item_id);
                  if (itemMatchesFilter(newItem, filterModeRef.current)) {
                    setItems((prev) =>
                      prev.some((it) => it.id === newItem.id) ? prev : [...prev, newItem]
                    );
                    streamEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }
                  if (newItem.sender_id !== user.id) {
                    api.markTimelineSeen(roomId).catch(() => {});
                  }
                } catch {
                  await pollNewerItems();
                }
              }

              // Update referenced entry card in-place if entry changed (edit, delete, check)
              if (data.entry_id) {
                try {
                  const updatedEntry = await api.getEntry(roomId, data.entry_id);
                  setItems((prev) =>
                    prev.map((it) =>
                      it.ref_entry_id === updatedEntry.id
                        ? { ...it, ref_entry: updatedEntry }
                        : it
                    )
                  );
                } catch {}
                onRefreshData();
              } else if (data.kind === 'ENTRY') {
                onRefreshData();
              }
            }
          } catch {}
        };

        ws.onclose = () => {
          if (pingInterval) {
            clearInterval(pingInterval);
            pingInterval = null;
          }
          if (!unmounted) {
            scheduleReconnect();
          }
        };

        ws.onerror = () => {
          if (ws && ws.readyState !== WebSocket.CLOSED) {
            ws.close();
          }
        };
      } catch {
        scheduleReconnect();
      }
    }

    connect();

    return () => {
      unmounted = true;
      if (ws) ws.close();
      if (pingInterval) clearInterval(pingInterval);
      if (fallbackPoll) clearInterval(fallbackPoll);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [roomId, user.id, pollNewerItems, onRefreshData, onRoomMemberJoined]);

  // Handle Send Text / Photo Message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasFriend) return;
    if (!draftText.trim() && selectedAttachments.length === 0) return;

    const idempotencyKey = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    setSending(true);

    try {
      const newItem = await api.postTimelineMessage(roomId, {
        message_text: draftText.trim() || undefined,
        reply_to_item_id: replyToItem?.id,
        attachment_ids: selectedAttachments.map((a) => a.id),
        idempotency_key: idempotencyKey,
      });

      setItems((prev) => {
        if (prev.some((it) => it.id === newItem.id)) return prev;
        return [...prev, newItem];
      });

      setDraftText('');
      setReplyToItem(null);
      setSelectedAttachments([]);
      localStorage.removeItem(`room_draft_${roomId}`);
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch (err: any) {
      alert(err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  // Handle Photo File Upload (up to 6 images)
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!hasFriend || !e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files).slice(0, 6);
    setUploadingPhotos(true);

    try {
      for (const file of files) {
        const media = await api.uploadMedia(roomId, file, 'CHAT');
        setSelectedAttachments((prev) => [...prev, media].slice(0, 6));
      }
    } catch (err: any) {
      alert(err.message || 'Image upload failed');
    } finally {
      setUploadingPhotos(false);
    }
  };

  // Checker "Looks good" quick action
  const handleMarkLooksGood = async (entry: Entry) => {
    setActionInProgressId(entry.id);
    try {
      const updated = await api.performEntryCheck(roomId, entry.id, { action: 'SEEN' });
      setItems((prev) =>
        prev.map((it) => (it.ref_entry_id === updated.id ? { ...it, ref_entry: updated } : it))
      );
      await pollNewerItems();
      onRefreshData();
    } catch (err: any) {
      alert(err.message || 'Action failed');
    } finally {
      setActionInProgressId(null);
    }
  };

  // Checker "Ask Question" quick submit
  const handleQuickQuestionSubmit = async (entryId: string) => {
    if (!quickQuestionText.trim()) return;
    setActionInProgressId(entryId);
    try {
      const updated = await api.performEntryCheck(roomId, entryId, {
        action: 'QUESTION',
        comment: quickQuestionText.trim(),
      });
      setItems((prev) =>
        prev.map((it) => (it.ref_entry_id === updated.id ? { ...it, ref_entry: updated } : it))
      );
      setQuickQuestionId(null);
      setQuickQuestionText('');
      await pollNewerItems();
      onRefreshData();
    } catch (err: any) {
      alert(err.message || 'Failed to submit question');
    } finally {
      setActionInProgressId(null);
    }
  };

  // Group items by day for clean separators
  const itemsWithDaySeparators = useMemo(() => {
    const list: Array<{ type: 'date'; label: string } | { type: 'item'; item: TimelineItem }> = [];
    let lastDate = '';

    for (const it of items) {
      const itDate = it.created_at.split('T')[0];
      if (itDate !== lastDate) {
        lastDate = itDate;
        list.push({ type: 'date', label: formatDateLabel(itDate) });
      }
      list.push({ type: 'item', item: it });
    }
    return list;
  }, [items]);

  const inviteEmptyCard = !hasFriend && isManager ? (
    <div className="bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-5 text-center space-y-3 shadow-2xs">
      <div className="w-10 h-10 rounded-full bg-[#F7F7F8] dark:bg-[#28282D] border border-[#E2E2E5] dark:border-[#2A2A2E] flex items-center justify-center mx-auto">
        <UserPlus className="w-5 h-5 text-[#1F1F23] dark:text-[#ECECEE]" />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
          Invite your friend to join
        </h3>
        <p className="text-xs text-[#8A8A92] mt-1 max-w-xs mx-auto">
          Share a private single-use link or 8-character code so they can view entries, ask questions, and chat. You can start recording entries now.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenInvite}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium px-4 rounded-lg hover:opacity-90 transition-opacity"
        >
          <UserPlus className="w-4 h-4" />
          Invite Friend
        </button>
        <button
          type="button"
          onClick={() => onOpenAddEntry('EXPENSE')}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 border border-[#E2E2E5] dark:border-[#2A2A2E] bg-[#F7F7F8] dark:bg-[#161618] text-[#1F1F23] dark:text-[#ECECEE] text-xs font-medium px-4 rounded-lg hover:bg-[#EFEFF1] dark:hover:bg-[#28282D] transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Entry
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col max-w-2xl mx-auto w-full relative overflow-hidden">
      {/* Filter Chip Row (All · Entries · Needs reply) */}
      <div className="px-4 py-1.5 border-b border-[#E2E2E5] dark:border-[#2A2A2E] bg-white dark:bg-[#1F1F23] flex items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(['ALL', 'ENTRIES', 'NEEDS_REPLY'] as const).map((mode) => {
            const labels = {
              ALL: 'All',
              ENTRIES: 'Entries',
              NEEDS_REPLY: 'Needs reply',
            };
            const isActive = filterMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23]'
                    : 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D]'
                }`}
              >
                {labels[mode]}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-[#8A8A92] shrink-0">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {/* Reconnecting indicator */}
      {wsStatus === 'reconnecting' && (
        <div className="px-4 py-1 bg-[#EFEFF1] dark:bg-[#28282D] border-b border-[#E2E2E5] dark:border-[#2A2A2E] text-center text-[11px] text-[#8A8A92] shrink-0">
          Reconnecting…
        </div>
      )}

      {/* Main Stream Area */}
      <div
        ref={streamContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-4"
      >
        {loadingOlder && (
          <div className="py-2 text-center text-[11px] text-[#8A8A92]">
            Loading older records...
          </div>
        )}

        {inviteEmptyCard}

        {loading ? (
          <div className="py-20 text-center text-xs text-[#8A8A92] flex flex-col items-center justify-center gap-2">
            <div className="w-5 h-5 border-2 border-[#E2E2E5] dark:border-[#2A2A2E] border-t-[#1F1F23] dark:border-t-[#ECECEE] rounded-full animate-spin" />
            Loading Room timeline...
          </div>
        ) : items.length === 0 ? (
          !inviteEmptyCard ? (
            <div className="py-12 flex flex-col items-center justify-center text-center p-6 text-[#8A8A92] text-xs">
              <p className="text-sm font-medium text-[#1F1F23] dark:text-[#ECECEE] mb-1">
                Nothing here yet.
              </p>
              <p className="max-w-xs mb-4">
                Say hi, or add your first money entry to start keeping clarity together.
              </p>
              {isManager && (
                <button
                  type="button"
                  onClick={() => onOpenAddEntry('EXPENSE')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium px-4 rounded-lg hover:opacity-90 transition-opacity"
                >
                  <Plus className="w-4 h-4" />
                  Add First Entry
                </button>
              )}
            </div>
          ) : null
        ) : (
          itemsWithDaySeparators.map((row, idx) => {
            if (row.type === 'date') {
              return (
                <div key={`date-${idx}`} className="flex items-center justify-center my-4">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#8A8A92] bg-[#F7F7F8] dark:bg-[#161618] px-3 py-0.5 rounded-full border border-[#E2E2E5] dark:border-[#2A2A2E]">
                    {row.label}
                  </span>
                </div>
              );
            }

            const item = row.item;

            // 1. SYSTEM Line
            if (item.kind === 'SYSTEM') {
              return (
                <div key={item.id} className="text-center my-2">
                  <span className="text-xs text-[#8A8A92] font-normal tracking-wide">
                    {item.body}
                  </span>
                </div>
              );
            }

            // 2. ENTRY Card (Full-width, centred, white surface)
            if (item.kind === 'ENTRY' && item.ref_entry) {
              const entry = item.ref_entry;
              const isIncome = entry.entry_type === 'INCOME';
              const isRemoved = entry.is_deleted;

              return (
                <div
                  key={item.id}
                  className="w-full bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-xl p-4 sm:p-5 shadow-2xs space-y-3 transition-colors group"
                >
                  {/* Top line: Category, Date, Status */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-[#8A8A92] min-w-0 truncate">
                      <span className="font-medium text-[#1F1F23] dark:text-[#ECECEE] truncate">
                        {entry.category?.name || 'General'}
                      </span>
                      <span>·</span>
                      <span className="shrink-0">{entry.entry_date}</span>
                      {entry.versions_count > 0 && (
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#8A8A92] shrink-0">
                          Edited
                        </span>
                      )}
                    </div>

                    {/* Plain status mark */}
                    <div className="text-xs shrink-0">
                      {isRemoved ? (
                        <span className="text-red-600 dark:text-red-400 font-medium">Removed</span>
                      ) : entry.status === 'NEW' ? (
                        <span className="text-[#1F1F23] dark:text-[#ECECEE] font-medium">New</span>
                      ) : entry.status === 'SEEN' ? (
                        <span className="text-[#8A8A92]">Seen</span>
                      ) : entry.status === 'QUESTION' ? (
                        <span className="text-[#1F1F23] dark:text-[#ECECEE] font-medium flex items-center gap-1">
                          <HelpCircle className="w-3.5 h-3.5" />
                          Question
                        </span>
                      ) : (
                        <span className="text-[#4A4A50] dark:text-[#A7A7AE]">Answered</span>
                      )}
                    </div>
                  </div>

                  {/* Description & Tabular Amount */}
                  <div
                    onClick={() => onSelectEntry(entry)}
                    className="flex items-baseline justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-semibold text-[#1F1F23] dark:text-[#ECECEE] group-hover:underline break-words">
                        {entry.description}
                      </h4>
                      {entry.notes && (
                        <p className="text-xs text-[#8A8A92] mt-0.5 truncate">
                          {entry.notes}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-base sm:text-lg font-semibold tabular-nums text-[#1F1F23] dark:text-[#ECECEE] flex items-center justify-end gap-1">
                        {isIncome ? (
                          <ArrowDownLeft className="w-4 h-4 text-[#1F1F23] dark:text-[#ECECEE]" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-[#8A8A92]" />
                        )}
                        <span>
                          {isIncome ? '+' : '−'}
                          {formatPaiseToINR(entry.amount_paise)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Attached receipt preview if present */}
                  {entry.receipts.length > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      {entry.receipts.map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => setActivePhotoViewer(rec.url)}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-[#E2E2E5] dark:border-[#2A2A2E] cursor-pointer hover:opacity-90"
                        >
                          <img
                            src={rec.thumbnail_url || rec.url}
                            alt="Receipt"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* If removed, show quiet reason */}
                  {isRemoved && entry.deleted_reason && (
                    <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 p-2 rounded-lg">
                      Removed by Manager: {entry.deleted_reason}
                    </div>
                  )}

                  {/* Checker quick actions bar on the card */}
                  {!isRemoved && isChecker && (
                    <div className="pt-2 border-t border-[#E2E2E5]/60 dark:border-[#2A2A2E]/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleMarkLooksGood(entry)}
                          disabled={actionInProgressId === entry.id || entry.status === 'SEEN'}
                          className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium transition-colors ${
                            entry.status === 'SEEN'
                              ? 'text-[#8A8A92] bg-[#F7F7F8] dark:bg-[#161618] cursor-default'
                              : 'bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] hover:opacity-90'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {entry.status === 'SEEN' ? 'Looks good ✓' : 'Looks good'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setQuickQuestionId(quickQuestionId === entry.id ? null : entry.id);
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs text-[#4A4A50] dark:text-[#C2C2C8] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D]"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          Ask question
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectEntry(entry)}
                        className="min-h-[44px] px-2 text-xs text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] underline"
                      >
                        Details
                      </button>
                    </div>
                  )}

                  {/* Quick Question Input Drawer under card */}
                  {quickQuestionId === entry.id && (
                    <div className="mt-2 p-2.5 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] space-y-2">
                      <input
                        type="text"
                        inputMode="text"
                        enterKeyHint="send"
                        placeholder="What would you like to ask about this entry?"
                        value={quickQuestionText}
                        onChange={(e) => setQuickQuestionText(e.target.value)}
                        autoFocus
                        className="w-full min-h-[44px] bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-md px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] focus:outline-hidden"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setQuickQuestionId(null)}
                          className="min-h-[44px] text-xs text-[#8A8A92] px-3"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickQuestionSubmit(entry.id)}
                          disabled={!quickQuestionText.trim() || actionInProgressId === entry.id}
                          className="min-h-[44px] px-4 bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] text-xs font-medium rounded-md disabled:opacity-50"
                        >
                          Send Question
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            // 3. MESSAGE or PHOTO Message
            const isMe = item.sender_id === user.id;
            const timeStr = new Date(item.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={item.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}
              >
                {!isMe && (
                  <span className="text-[11px] text-[#8A8A92] mb-1 px-1">
                    {item.sender?.full_name || 'Friend'}
                  </span>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 space-y-1.5 shadow-2xs ${
                    isMe
                      ? 'bg-[#1F1F23] text-white rounded-br-xs'
                      : 'bg-[#EFEFF1] dark:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] rounded-bl-xs'
                  }`}
                >
                  {/* Replied Snippet */}
                  {item.reply_to && (
                    <div
                      className={`text-xs p-2 rounded-lg mb-1.5 border-l-2 ${
                        isMe
                          ? 'bg-black/30 border-white/60 text-white/80'
                          : 'bg-black/5 dark:bg-white/5 border-[#1F1F23] dark:border-[#ECECEE] text-[#4A4A50] dark:text-[#A7A7AE]'
                      }`}
                    >
                      <div className="font-semibold text-[10px] uppercase">
                        {item.reply_to.sender_name || 'Friend'}
                      </div>
                      <div className="truncate text-xs">
                        {item.reply_to.body || item.reply_to.ref_entry_desc || 'Attached Photo'}
                      </div>
                    </div>
                  )}

                  {/* Referenced entry compact badge */}
                  {item.ref_entry && (
                    <button
                      type="button"
                      onClick={() => onSelectEntry(item.ref_entry!)}
                      className={`w-full text-left text-xs px-2.5 py-1.5 rounded-lg mb-1 border ${
                        isMe
                          ? 'bg-white/10 border-white/20 text-white'
                          : 'bg-white/70 dark:bg-[#1F1F23] border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE]'
                      }`}
                    >
                      Re: {item.ref_entry.description} ({formatPaiseToINR(item.ref_entry.amount_paise)})
                    </button>
                  )}

                  {/* Text Body */}
                  {item.body && (
                    <p className="text-sm whitespace-pre-wrap leading-relaxed break-words">
                      {item.body}
                    </p>
                  )}

                  {/* Photo Grid (1, 2, 3, 4+ with "+N") */}
                  {item.media_files.length > 0 && (
                    <div
                      className={`grid gap-1.5 mt-1.5 ${
                        item.media_files.length === 1
                          ? 'grid-cols-1'
                          : item.media_files.length === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-2 sm:grid-cols-3'
                      }`}
                    >
                      {item.media_files.map((photo, pIdx) => {
                        const isFourthPlus = item.media_files.length > 4 && pIdx === 3;
                        const extraCount = item.media_files.length - 4;

                        if (pIdx > 3 && item.media_files.length > 4) return null;

                        return (
                          <div
                            key={photo.id}
                            onClick={() => setActivePhotoViewer(photo.url)}
                            className="relative aspect-square rounded-lg overflow-hidden cursor-pointer group/img bg-[#E2E2E5] dark:bg-[#2A2A2E]"
                          >
                            <img
                              src={photo.thumbnail_url || photo.url}
                              alt="timeline photo"
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {isFourthPlus && extraCount > 0 ? (
                              <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-semibold text-sm">
                                +{extraCount}
                              </div>
                            ) : (
                              <div className="absolute inset-0 bg-black/20 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center text-white">
                                <Maximize2 className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Timestamp & Seen ticks */}
                  <div
                    className={`flex items-center justify-end gap-1 text-[10px] mt-0.5 ${
                      isMe ? 'text-white/60' : 'text-[#8A8A92]'
                    }`}
                  >
                    <span>{timeStr}</span>
                    {isMe && (
                      <span title={item.seen_at ? 'Seen' : 'Delivered'}>
                        {item.seen_at ? (
                          <CheckCheck className="w-3 h-3 text-white" />
                        ) : (
                          <Check className="w-3 h-3 text-white/70" />
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {/* Reply trigger button (visible on mobile tap / desktop hover) */}
                {hasFriend && (
                  <button
                    type="button"
                    onClick={() => setReplyToItem(item)}
                    className="sm:opacity-0 sm:group-hover:opacity-100 transition-opacity text-[11px] text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] flex items-center gap-1 mt-0.5 px-1 min-h-[28px]"
                  >
                    <CornerUpLeft className="w-3 h-3" />
                    Reply
                  </button>
                )}
              </div>
            );
          })
        )}
        <div ref={streamEndRef} />
      </div>

      {/* Bottom Composer — sits strictly above mobile tab bar */}
      <div className="p-2.5 sm:p-3 bg-white dark:bg-[#1F1F23] border-t border-[#E2E2E5] dark:border-[#2A2A2E] shrink-0">
        {/* Reply to Preview */}
        {replyToItem && (
          <div className="flex items-center justify-between p-2 mb-2 rounded-lg bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] text-xs">
            <div className="truncate">
              <span className="font-semibold text-[#1F1F23] dark:text-[#ECECEE]">
                Replying to {replyToItem.sender?.full_name || 'Item'}:{' '}
              </span>
              <span className="text-[#8A8A92]">
                {replyToItem.body || replyToItem.ref_entry?.description || 'Attached Photo'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReplyToItem(null)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Uploaded attachments preview */}
        {selectedAttachments.length > 0 && (
          <div className="flex gap-2 mb-2 overflow-x-auto py-1">
            {selectedAttachments.map((att) => (
              <div
                key={att.id}
                className="relative group w-12 h-12 rounded-lg overflow-hidden border border-[#E2E2E5] dark:border-[#2A2A2E] shrink-0"
              >
                <img
                  src={att.thumbnail_url || att.url}
                  alt="preview"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setSelectedAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="absolute inset-0 bg-black/50 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Composer controls */}
        <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
          {/* Manager "+" button opens Add income / Add expense (always active for Manager) */}
          {isManager && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowManagerPlusMenu(!showManagerPlusMenu)}
                title="Add income or expense"
                aria-label="Add entry"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] text-[#1F1F23] dark:text-[#ECECEE] hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>

              {showManagerPlusMenu && (
                <div className="absolute bottom-13 left-0 w-40 bg-white dark:bg-[#1F1F23] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg shadow-lg p-1 space-y-1 text-xs z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setShowManagerPlusMenu(false);
                      onOpenAddEntry('EXPENSE');
                    }}
                    className="w-full min-h-[44px] text-left px-3 rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] font-medium"
                  >
                    Add Expense (−)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowManagerPlusMenu(false);
                      onOpenAddEntry('INCOME');
                    }}
                    className="w-full min-h-[44px] text-left px-3 rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#28282D] text-[#1F1F23] dark:text-[#ECECEE] font-medium"
                  >
                    Add Income (+)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Photo Button (up to 6) */}
          <label
            title={hasFriend ? 'Attach photos (up to 6)' : 'Chat opens when your friend joins'}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#E2E2E5] dark:border-[#2A2A2E] shrink-0 transition-colors ${
              hasFriend
                ? 'text-[#8A8A92] hover:text-[#1F1F23] dark:hover:text-[#ECECEE] cursor-pointer'
                : 'text-[#A7A7AE] opacity-50 cursor-not-allowed'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic"
              onChange={handlePhotoSelect}
              disabled={!hasFriend || uploadingPhotos}
              className="hidden"
            />
          </label>

          {/* Message Input (>= 16px text-base) */}
          <input
            type="text"
            inputMode="text"
            enterKeyHint="send"
            placeholder={
              !hasFriend
                ? 'Chat opens when your friend joins'
                : uploadingPhotos
                ? 'Uploading photos...'
                : 'Message your friend...'
            }
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            disabled={!hasFriend || sending}
            className="flex-1 min-w-0 min-h-[44px] bg-[#F7F7F8] dark:bg-[#161618] border border-[#E2E2E5] dark:border-[#2A2A2E] rounded-lg px-3 py-2 text-base text-[#1F1F23] dark:text-[#ECECEE] placeholder-[#A7A7AE] focus:outline-hidden focus:border-[#1F1F23] dark:focus:border-[#ECECEE] disabled:opacity-60"
          />

          {/* Send */}
          <button
            type="submit"
            disabled={!hasFriend || sending || (!draftText.trim() && selectedAttachments.length === 0)}
            aria-label="Send message"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-[#1F1F23] dark:bg-[#ECECEE] text-white dark:text-[#1F1F23] hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Full screen photo viewer */}
      {activePhotoViewer && (
        <div
          className="fixed inset-0 z-60 bg-black/85 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setActivePhotoViewer(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh]">
            <img
              src={activePhotoViewer}
              alt="fullscreen"
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
            />
            <button
              type="button"
              onClick={() => setActivePhotoViewer(null)}
              aria-label="Close image viewer"
              className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center bg-black/60 text-white rounded-full hover:bg-black/80"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
