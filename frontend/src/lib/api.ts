import {
  User, Room, BalanceSummary, Entry, RoomInvite, InviteDetails, MediaFile, EntryVersion,
  Message, MonthlyReportItem, CategorySpendingItem, ActivityEvent, Notification,
  TimelineFeed, TimelineItem
} from './types';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    credentials: 'include',
  });

  if (!res.ok) {
    let errorMsg = 'An error occurred';
    try {
      const errorData = await res.json();
      if (typeof errorData.detail === 'string') {
        errorMsg = errorData.detail;
      } else if (Array.isArray(errorData.detail) && errorData.detail[0]?.msg) {
        errorMsg = errorData.detail[0].msg;
      } else if (errorData.message) {
        errorMsg = errorData.message;
      }
    } catch {
      errorMsg = res.statusText || errorMsg;
    }
    throw new Error(errorMsg);
  }

  return res.json();
}

export const api = {
  async health(): Promise<{ status: string; app: string; tagline: string }> {
    return request<{ status: string; app: string; tagline: string }>('/api/health');
  },

  // Auth
  async register(data: { email: string; password: string; full_name: string }): Promise<User> {
    return request<User>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async login(data: { email: string; password: string }): Promise<User> {
    return request<User>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async logout(): Promise<void> {
    await request('/api/auth/logout', { method: 'POST' });
  },

  async getMe(): Promise<{ authenticated: boolean; user: User | null }> {
    return request<{ authenticated: boolean; user: User | null }>('/api/auth/me');
  },

  // Rooms
  async listRooms(): Promise<Room[]> {
    return request<Room[]>('/api/rooms');
  },

  async createRoom(data: { name: string; opening_balance_paise: number }): Promise<Room> {
    return request<Room>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getRoom(roomId: string): Promise<Room> {
    return request<Room>(`/api/rooms/${roomId}`);
  },

  async createInvite(roomId: string, regenerate = false): Promise<RoomInvite> {
    const q = regenerate ? '?regenerate=true' : '';
    return request<RoomInvite>(`/api/rooms/${roomId}/invites${q}`, {
      method: 'POST',
    });
  },

  async checkInvite(inviteCode: string): Promise<InviteDetails> {
    return request<InviteDetails>(`/api/invites/${inviteCode}`);
  },

  async joinRoom(inviteCode: string): Promise<Room> {
    return request<Room>(`/api/invites/${inviteCode}/join`, {
      method: 'POST',
    });
  },

  // Entries & Balance
  async getBalance(roomId: string): Promise<BalanceSummary> {
    return request<BalanceSummary>(`/api/rooms/${roomId}/balance`);
  },

  async getEntry(roomId: string, entryId: string): Promise<Entry> {
    return request<Entry>(`/api/rooms/${roomId}/entries/${entryId}`);
  },

  async listEntries(
    roomId: string,
    params?: { month?: string; category_id?: string; status?: string; search?: string }
  ): Promise<Entry[]> {
    const searchParams = new URLSearchParams();
    if (params?.month) searchParams.set('month', params.month);
    if (params?.category_id) searchParams.set('category_id', params.category_id);
    if (params?.status) searchParams.set('status', params.status);
    if (params?.search) searchParams.set('search', params.search);

    const query = searchParams.toString();
    return request<Entry[]>(`/api/rooms/${roomId}/entries${query ? `?${query}` : ''}`);
  },

  async createEntry(
    roomId: string,
    data: {
      entry_type: 'EXPENSE' | 'INCOME';
      amount_paise: number;
      description: string;
      entry_date: string;
      category_id?: string;
      notes?: string;
      receipt_ids?: string[];
    }
  ): Promise<Entry> {
    return request<Entry>(`/api/rooms/${roomId}/entries`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateEntry(
    roomId: string,
    entryId: string,
    data: Partial<{
      entry_type: 'EXPENSE' | 'INCOME';
      amount_paise: number;
      description: string;
      entry_date: string;
      category_id: string;
      notes: string;
      receipt_ids: string[];
    }>
  ): Promise<Entry> {
    return request<Entry>(`/api/rooms/${roomId}/entries/${entryId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteEntry(roomId: string, entryId: string, reason: string): Promise<Entry> {
    return request<Entry>(`/api/rooms/${roomId}/entries/${entryId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    });
  },

  async getEntryVersions(roomId: string, entryId: string): Promise<EntryVersion[]> {
    return request<EntryVersion[]>(`/api/rooms/${roomId}/entries/${entryId}/versions`);
  },

  async performEntryCheck(
    roomId: string,
    entryId: string,
    data: { action: 'SEEN' | 'QUESTION' | 'ANSWER'; comment?: string }
  ): Promise<Entry> {
    return request<Entry>(`/api/rooms/${roomId}/entries/${entryId}/checks`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Media
  async uploadMedia(roomId: string, file: File, source: 'RECEIPT' | 'CHAT' = 'RECEIPT'): Promise<MediaFile> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`/api/rooms/${roomId}/media/upload?source=${source}`, {
      method: 'POST',
      body: formData,
      credentials: 'include',
    });

    if (!res.ok) {
      let errorMsg = 'Upload failed';
      try {
        const errorData = await res.json();
        errorMsg = errorData.detail || errorMsg;
      } catch {
        errorMsg = res.statusText || errorMsg;
      }
      throw new Error(errorMsg);
    }

    return res.json();
  },

  async listMedia(roomId: string, source?: 'RECEIPT' | 'CHAT'): Promise<MediaFile[]> {
    const query = source ? `?source=${source}` : '';
    return request<MediaFile[]>(`/api/rooms/${roomId}/media${query}`);
  },

  // Chat
  async listMessages(roomId: string): Promise<Message[]> {
    return request<Message[]>(`/api/rooms/${roomId}/messages`);
  },

  async sendMessage(
    roomId: string,
    data: {
      message_text?: string;
      reply_to_id?: string;
      entry_ref_id?: string;
      attachment_ids?: string[];
    }
  ): Promise<Message> {
    return request<Message>(`/api/rooms/${roomId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Reports, CSV & Activity
  async getMonthlyReport(roomId: string): Promise<MonthlyReportItem[]> {
    return request<MonthlyReportItem[]>(`/api/rooms/${roomId}/reports/monthly`);
  },

  async getCategorySpending(roomId: string): Promise<CategorySpendingItem[]> {
    return request<CategorySpendingItem[]>(`/api/rooms/${roomId}/reports/categories`);
  },

  async listActivity(roomId: string): Promise<ActivityEvent[]> {
    return request<ActivityEvent[]>(`/api/rooms/${roomId}/activity`);
  },

  async listNotifications(roomId: string): Promise<Notification[]> {
    return request<Notification[]>(`/api/rooms/${roomId}/notifications`);
  },

  async markNotificationsRead(roomId: string): Promise<void> {
    await request(`/api/rooms/${roomId}/notifications/read`, { method: 'POST' });
  },

  // Timeline (Unified Feed)
  async getTimeline(
    roomId: string,
    params?: {
      limit?: number;
      before_created_at?: string;
      before_id?: string;
      after_item_id?: string;
      filter?: 'ALL' | 'ENTRIES' | 'NEEDS_REPLY';
    }
  ): Promise<TimelineFeed> {
    const sp = new URLSearchParams();
    if (params?.limit) sp.set('limit', params.limit.toString());
    if (params?.before_created_at) sp.set('before_created_at', params.before_created_at);
    if (params?.before_id) sp.set('before_id', params.before_id);
    if (params?.after_item_id) sp.set('after_item_id', params.after_item_id);
    if (params?.filter) sp.set('filter', params.filter);

    const query = sp.toString();
    return request<TimelineFeed>(`/api/rooms/${roomId}/timeline${query ? `?${query}` : ''}`);
  },

  async getTimelineItem(roomId: string, itemId: string): Promise<TimelineItem> {
    return request<TimelineItem>(`/api/rooms/${roomId}/timeline/items/${itemId}`);
  },

  async postTimelineMessage(
    roomId: string,
    data: {
      message_text?: string;
      reply_to_item_id?: string;
      ref_entry_id?: string;
      attachment_ids?: string[];
      idempotency_key?: string;
    }
  ): Promise<TimelineItem> {
    return request<TimelineItem>(`/api/rooms/${roomId}/timeline/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async markTimelineSeen(roomId: string, lastItemId?: string): Promise<void> {
    const query = lastItemId ? `?last_item_id=${lastItemId}` : '';
    await request(`/api/rooms/${roomId}/timeline/seen${query}`, { method: 'POST' });
  },
};
