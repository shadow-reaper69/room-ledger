export type RoomRole = 'MANAGER' | 'CHECKER';
export type EntryType = 'EXPENSE' | 'INCOME';
export type EntryStatus = 'NEW' | 'SEEN' | 'QUESTION' | 'ANSWERED';
export type CheckAction = 'SEEN' | 'QUESTION' | 'ANSWER';
export type MediaSource = 'RECEIPT' | 'CHAT';
export type TimelineItemKind = 'MESSAGE' | 'PHOTO' | 'ENTRY' | 'SYSTEM';

export interface User {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
}

export interface MediaFile {
  id: string;
  room_id: string;
  uploaded_by: string | null;
  source: MediaSource;
  original_filename: string | null;
  mime_type: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  created_at: string;
  url: string;
  thumbnail_url: string | null;
}

export interface EntryCheck {
  id: string;
  entry_id: string;
  user_id: string | null;
  action: CheckAction;
  comment: string | null;
  created_at: string;
  user?: User;
}

export interface EntryVersion {
  id: string;
  entry_id: string;
  version_number: number;
  category_id: string | null;
  entry_type: EntryType;
  amount_paise: number;
  description: string;
  entry_date: string;
  notes: string | null;
  edited_by: string | null;
  created_at: string;
  editor?: User;
}

export interface Entry {
  id: string;
  room_id: string;
  category_id: string | null;
  created_by: string | null;
  entry_type: EntryType;
  amount_paise: number;
  description: string;
  entry_date: string;
  notes: string | null;
  status: EntryStatus;
  is_deleted: boolean;
  deleted_reason: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  category?: Category;
  creator?: User;
  receipts: MediaFile[];
  versions_count: number;
  checks: EntryCheck[];
}

export interface TimelineReplySnippet {
  id: string;
  kind: TimelineItemKind;
  sender_name?: string | null;
  body?: string | null;
  ref_entry_desc?: string | null;
}

export interface TimelineItem {
  id: string;
  room_id: string;
  kind: TimelineItemKind;
  sender_id?: string | null;
  sender?: User | null;
  ref_entry_id?: string | null;
  ref_entry?: Entry | null;
  reply_to_item_id?: string | null;
  reply_to?: TimelineReplySnippet | null;
  body?: string | null;
  created_at: string;
  delivered_at?: string | null;
  seen_at?: string | null;
  idempotency_key?: string | null;
  media_files: MediaFile[];
}

export interface TimelineFeed {
  items: TimelineItem[];
  has_more: boolean;
  next_cursor_created_at?: string | null;
  next_cursor_id?: string | null;
}

export interface RoomMember {
  id: string;
  user_id: string;
  role: RoomRole;
  joined_at: string;
  user?: User;
}

export interface Room {
  id: string;
  name: string;
  currency: string;
  opening_balance_paise: number;
  created_by: string | null;
  created_at: string;
  current_user_role: RoomRole;
  members: RoomMember[];
  categories: Category[];
}

export interface BalanceSummary {
  opening_balance_paise: number;
  total_income_paise: number;
  total_expense_paise: number;
  current_balance_paise: number;
  this_month_income_paise: number;
  this_month_expense_paise: number;
  currency: string;
}

export interface RoomInvite {
  id: string;
  room_id: string;
  invite_code: string;
  role: RoomRole;
  expires_at: string;
  is_expired: boolean;
  used_at: string | null;
  revoked_at?: string | null;
  invite_url: string;
}

export interface InviteDetails {
  room_name: string;
  inviter_name: string;
  role: RoomRole;
  expires_at: string;
  is_valid: boolean;
  status?: string;
  reason?: string | null;
}

export interface MessageReplySummary {
  id: string;
  sender_name: string;
  message_text: string | null;
}

export interface EntryRefSummary {
  id: string;
  description: string;
  amount_paise: number;
  entry_type: string;
  status: string;
}

export interface Message {
  id: string;
  room_id: string;
  sender_id: string | null;
  message_text: string | null;
  reply_to_id: string | null;
  entry_ref_id: string | null;
  created_at: string;
  sender?: User;
  attachments: MediaFile[];
  reply_to?: MessageReplySummary;
  entry_ref?: EntryRefSummary;
}

export interface MonthlyReportItem {
  month: string;
  income_paise: number;
  expense_paise: number;
  net_paise: number;
}

export interface CategorySpendingItem {
  category_id: string | null;
  category_name: string;
  amount_paise: number;
  percentage: number;
  entries_count: number;
}

export interface ActivityEvent {
  id: string;
  room_id: string;
  actor_id: string | null;
  event_type: string;
  description: string;
  entry_id: string | null;
  created_at: string;
  actor?: User;
}

export interface Notification {
  id: string;
  room_id: string;
  recipient_id: string;
  title: string;
  body: string;
  entry_id: string | null;
  is_read: boolean;
  created_at: string;
}
