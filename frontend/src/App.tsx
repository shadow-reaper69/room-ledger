import React, { useState, useEffect, useCallback } from 'react';
import { api } from './lib/api';
import { User, Room, BalanceSummary, Entry } from './lib/types';
import { Header } from './components/Header';
import { Navigation, ActiveTab } from './components/Navigation';
import { TimelineView } from './components/TimelineView';
import { MediaGalleryView } from './components/MediaGalleryView';
import { MoreView } from './components/MoreView';
import { AddEntryModal } from './components/AddEntryModal';
import { EntryDetailModal } from './components/EntryDetailModal';
import { InviteModal } from './components/InviteModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { AuthModal } from './components/AuthModal';
import { JoinInviteScreen } from './components/JoinInviteScreen';
import { RoomPickerScreen } from './components/RoomPickerScreen';

const PENDING_INVITE_KEY = 'room_pending_invite';
const SELECTED_ROOM_KEY = 'room_selected_id';
const THEME_KEY = 'room_theme';

function parseInviteCodeFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/join\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [room, setRoom] = useState<Room | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [balance, setBalance] = useState<BalanceSummary | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('timeline');

  // Modals
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [addEntryType, setAddEntryType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);

  // Invite flow state: sync URL (/join/:code) with sessionStorage
  const [inviteCode, setInviteCode] = useState<string | null>(() => {
    const urlCode = parseInviteCodeFromUrl();
    if (urlCode) {
      sessionStorage.setItem(PENDING_INVITE_KEY, urlCode);
      return urlCode;
    }
    const storedCode = sessionStorage.getItem(PENDING_INVITE_KEY);
    if (storedCode) {
      window.history.replaceState({}, '', `/join/${storedCode}`);
      return storedCode;
    }
    return null;
  });

  // Sync URL popstate (back/forward navigation)
  useEffect(() => {
    const onPopState = () => {
      const urlCode = parseInviteCodeFromUrl();
      if (urlCode) {
        sessionStorage.setItem(PENDING_INVITE_KEY, urlCode);
        setInviteCode(urlCode);
      } else {
        setInviteCode(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync theme to <html> and listen to system changes if no manual choice was stored
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handleChange = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem(THEME_KEY)) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem(THEME_KEY, next);
      return next;
    });
  };

  // Ping /api/health & check Auth on load (showing "Waking the room up…" during Render free-tier cold start)
  const checkUser = useCallback(async () => {
    const coldTimer = setTimeout(() => {
      setWakingUp(true);
    }, 1200);

    try {
      // Ping health first (retries once on cold-start 502/network hiccup)
      try {
        await api.health();
      } catch {
        await new Promise((r) => setTimeout(r, 1500));
        await api.health().catch(() => {});
      }

      const res = await api.getMe();
      if (res.authenticated && res.user) {
        setUser(res.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      clearTimeout(coldTimer);
      setWakingUp(false);
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkUser();
  }, [checkUser]);

  // Load User's rooms (ordered most recently joined first by server)
  const loadUserRooms = useCallback(async () => {
    if (!user) return;
    try {
      const list = await api.listRooms();
      setRooms(list);
      setRoomsLoaded(true);

      const savedSelectedId = sessionStorage.getItem(SELECTED_ROOM_KEY);
      if (list.length === 0) {
        setRoom(null);
      } else if (list.length === 1) {
        setRoom(list[0]);
        sessionStorage.setItem(SELECTED_ROOM_KEY, list[0].id);
      } else if (savedSelectedId) {
        const matched = list.find((r) => r.id === savedSelectedId);
        setRoom(matched || null);
      } else {
        // Multiple rooms: let user choose in RoomPickerScreen instead of silently picking rooms[0]
        setRoom(null);
      }
    } catch (err) {
      console.error('Failed to load rooms:', err);
      setRoomsLoaded(true);
    }
  }, [user]);

  useEffect(() => {
    if (user && !inviteCode) {
      loadUserRooms();
    }
  }, [user, inviteCode, loadUserRooms]);

  // Refresh active room metadata (used when friend joins without full page reload)
  const refreshActiveRoom = useCallback(async () => {
    if (!room) return;
    try {
      const updated = await api.getRoom(room.id);
      setRoom(updated);
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      console.error('Failed to refresh room:', err);
    }
  }, [room]);

  // Load Balance
  const loadRoomBalance = useCallback(async () => {
    if (!room) return;
    try {
      const bal = await api.getBalance(room.id);
      setBalance(bal);
    } catch (err) {
      console.error('Failed to load room balance:', err);
    }
  }, [room]);

  useEffect(() => {
    if (room) {
      loadRoomBalance();
    }
  }, [room, loadRoomBalance]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      sessionStorage.removeItem(SELECTED_ROOM_KEY);
      setUser(null);
      setRooms([]);
      setRoomsLoaded(false);
      setRoom(null);
      setBalance(null);
      setCreatingRoom(false);
    }
  };

  const navigateToInvite = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    sessionStorage.setItem(PENDING_INVITE_KEY, clean);
    window.history.pushState({}, '', `/join/${clean}`);
    setInviteCode(clean);
  };

  const clearInviteState = () => {
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    window.history.replaceState({}, '', '/');
    setInviteCode(null);
  };

  // Initial loading / cold start state
  if (checkingAuth) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] text-center">
        <div className="w-5 h-5 border-2 border-[#E2E2E5] dark:border-[#2A2A2E] border-t-[#1F1F23] dark:border-t-[#ECECEE] rounded-full animate-spin mb-3" />
        <p className="text-xs font-medium text-[#1F1F23] dark:text-[#ECECEE]">
          {wakingUp ? 'Waking the room up…' : 'Loading Room…'}
        </p>
        {wakingUp && (
          <p className="text-[11px] text-[#8A8A92] mt-1 max-w-xs">
            First visit after idle takes a few seconds on the free tier.
          </p>
        )}
      </div>
    );
  }

  // Handle Join Invite link screen (works both logged-out and logged-in on one page)
  if (inviteCode) {
    return (
      <JoinInviteScreen
        inviteCode={inviteCode}
        user={user}
        onAuthSuccess={(authedUser) => {
          setUser(authedUser);
        }}
        onJoined={(joinedRoom) => {
          sessionStorage.removeItem(PENDING_INVITE_KEY);
          sessionStorage.setItem(SELECTED_ROOM_KEY, joinedRoom.id);
          window.history.replaceState({}, '', '/');
          setInviteCode(null);
          setCreatingRoom(false);
          setRooms((prev) => [joinedRoom, ...prev.filter((r) => r.id !== joinedRoom.id)]);
          setRoomsLoaded(true);
          setRoom(joinedRoom);
        }}
        onCancel={() => {
          clearInviteState();
          if (user) {
            loadUserRooms();
          }
        }}
        onLogout={handleLogout}
      />
    );
  }

  // If not logged in
  if (!user) {
    return (
      <AuthModal
        onSuccess={(u) => {
          setUser(u);
          setRoomsLoaded(false);
        }}
      />
    );
  }

  // Waiting for rooms list after login
  if (!roomsLoaded) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] text-xs text-[#8A8A92]">
        <div className="w-5 h-5 border-2 border-[#E2E2E5] dark:border-[#2A2A2E] border-t-[#1F1F23] dark:border-t-[#ECECEE] rounded-full animate-spin mb-2" />
        Loading your rooms...
      </div>
    );
  }

  // If user has no rooms or clicked Create New Room
  if (rooms.length === 0 || creatingRoom) {
    return (
      <CreateRoomModal
        onRoomCreated={(newRoom) => {
          setCreatingRoom(false);
          setRooms((prev) => [newRoom, ...prev]);
          sessionStorage.setItem(SELECTED_ROOM_KEY, newRoom.id);
          setRoom(newRoom);
        }}
        onEnterInviteCode={navigateToInvite}
        onLogout={handleLogout}
      />
    );
  }

  // If user belongs to more than one room and hasn't picked one yet
  if (!room && rooms.length > 1) {
    return (
      <RoomPickerScreen
        rooms={rooms}
        user={user}
        onSelectRoom={(chosen) => {
          sessionStorage.setItem(SELECTED_ROOM_KEY, chosen.id);
          setRoom(chosen);
        }}
        onCreateNew={() => setCreatingRoom(true)}
        onEnterInviteCode={navigateToInvite}
        onLogout={handleLogout}
      />
    );
  }

  if (!room) return null;

  const hasFriend = room.members.length >= 2;

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#F7F7F8] dark:bg-[#161618] flex flex-col transition-colors selection:bg-[#E2E2E5] selection:text-[#1F1F23]">
      {/* Header (always visible across tabs) */}
      <Header
        room={room}
        balance={balance}
        user={user}
        hasMultipleRooms={rooms.length > 1}
        onSwitchRoom={() => {
          sessionStorage.removeItem(SELECTED_ROOM_KEY);
          setRoom(null);
          setBalance(null);
        }}
        onOpenInvite={() => setShowInviteModal(true)}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Desktop / Mobile Tabs Navigation: Timeline · Media · More */}
      <Navigation
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        unreadCount={0}
      />

      {/* Main Tab Views — bounded strictly above fixed bottom tab bar on mobile */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden pb-[calc(58px+env(safe-area-inset-bottom,0px))] sm:pb-0">
        {activeTab === 'timeline' && (
          <TimelineView
            roomId={room.id}
            user={user}
            userRole={room.current_user_role}
            hasFriend={hasFriend}
            categories={room.categories}
            onOpenAddEntry={(type) => {
              setAddEntryType(type || 'EXPENSE');
              setShowAddEntry(true);
            }}
            onOpenInvite={() => setShowInviteModal(true)}
            onSelectEntry={(entry) => setSelectedEntry(entry)}
            onRefreshData={loadRoomBalance}
            onRoomMemberJoined={refreshActiveRoom}
          />
        )}

        {activeTab === 'media' && <MediaGalleryView roomId={room.id} />}

        {activeTab === 'more' && <MoreView roomId={room.id} room={room} />}
      </main>

      {/* Modals */}
      <AddEntryModal
        roomId={room.id}
        categories={room.categories}
        isOpen={showAddEntry}
        defaultType={addEntryType}
        onClose={() => setShowAddEntry(false)}
        onEntryCreated={loadRoomBalance}
      />

      <EntryDetailModal
        roomId={room.id}
        entry={selectedEntry}
        categories={room.categories}
        userRole={room.current_user_role}
        isOpen={!!selectedEntry}
        onClose={() => setSelectedEntry(null)}
        onEntryUpdated={(updated) => {
          if (updated) setSelectedEntry(updated);
          loadRoomBalance();
        }}
      />

      <InviteModal
        roomId={room.id}
        roomName={room.name}
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
      />
    </div>
  );
}

export default App;
