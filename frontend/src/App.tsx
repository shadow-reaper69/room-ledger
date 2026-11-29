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

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('room_theme') as 'light' | 'dark') || 'light';
  });

  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [room, setRoom] = useState<Room | null>(null);
  const [balance, setBalance] = useState<BalanceSummary | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('timeline');

  // Modals
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [addEntryType, setAddEntryType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Check URL path for invite link (/join/:inviteCode)
  const path = window.location.pathname;
  const inviteCodeMatch = path.match(/^\/join\/([a-zA-Z0-9_-]+)/);
  const currentInviteCode = inviteCodeMatch ? inviteCodeMatch[1] : null;

  // Sync theme
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('room_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  // Check Auth
  const checkUser = useCallback(async () => {
    try {
      const res = await api.getMe();
      if (res.authenticated && res.user) {
        setUser(res.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkUser();
  }, [checkUser]);

  // Load User's rooms
  const loadUserRoom = useCallback(async () => {
    if (!user) return;
    try {
      const rooms = await api.listRooms();
      if (rooms.length > 0) {
        setRoom(rooms[0]);
      } else {
        setRoom(null);
      }
    } catch (err) {
      console.error('Failed to load rooms:', err);
    }
  }, [user]);

  useEffect(() => {
    if (user && !currentInviteCode) {
      loadUserRoom();
    }
  }, [user, currentInviteCode, loadUserRoom]);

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
      setUser(null);
      setRoom(null);
      setBalance(null);
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // Loading Screen
  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#F7F7F8] dark:bg-[#161618] text-xs text-[#8A8A92]">
        Loading Room...
      </div>
    );
  }

  // Handle Join Invite link screen
  if (currentInviteCode) {
    return (
      <JoinInviteScreen
        inviteCode={currentInviteCode}
        user={user}
        onJoined={(joinedRoom) => {
          setRoom(joinedRoom);
          window.history.pushState({}, '', '/');
        }}
        onRequestAuth={() => setShowAuthModal(true)}
      />
    );
  }

  // If not logged in
  if (!user) {
    return <AuthModal onSuccess={(u) => setUser(u)} />;
  }

  // If logged in but has no room yet
  if (!room) {
    return (
      <CreateRoomModal
        onRoomCreated={(newRoom) => setRoom(newRoom)}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F8] dark:bg-[#161618] flex flex-col transition-colors selection:bg-[#E2E2E5] selection:text-[#1F1F23]">
      {/* Header (always visible across tabs) */}
      <Header
        room={room}
        balance={balance}
        user={user}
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

      {/* Main Tab Views */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'timeline' && (
          <TimelineView
            roomId={room.id}
            user={user}
            userRole={room.current_user_role}
            categories={room.categories}
            onOpenAddEntry={(type) => {
              setAddEntryType(type || 'EXPENSE');
              setShowAddEntry(true);
            }}
            onSelectEntry={(entry) => setSelectedEntry(entry)}
            onRefreshData={loadRoomBalance}
          />
        )}

        {activeTab === 'media' && (
          <MediaGalleryView roomId={room.id} />
        )}

        {activeTab === 'more' && (
          <MoreView roomId={room.id} room={room} />
        )}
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
        onEntryUpdated={loadRoomBalance}
      />

      <InviteModal
        roomId={room.id}
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
      />

      {showAuthModal && (
        <AuthModal
          onSuccess={(u) => {
            setUser(u);
            setShowAuthModal(false);
          }}
        />
      )}
    </div>
  );
}

export default App;
