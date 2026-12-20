export type UserRole = 'user' | 'admin';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  is_lifetime: boolean;
  has_ebook?: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
}

export interface Trick {
  id: string;
  category_id: string;
  title: string;
  description: string;
  youtube_url: string;
  is_free: boolean;
  sort_order: number;
  created_at: string;
  correct_answer?: string;
}

export interface AppSettings {
  original_price: number;
  sale_price: number;
  discount_enabled: boolean;
  discount_end_at: string | null;
  discount_label: string;
  updated_at?: string;
}

export interface UserProgress {
  id: string;
  user_id: string;
  trick_id: string;
  completed_at: string;
}

export type TransactionStatus = 'pending' | 'paid' | 'failed';

export interface Transaction {
  id: string;
  order_id: string;
  user_id: string;
  amount: number;
  payment_type: string | null;
  status: TransactionStatus;
  includes_ebook?: boolean;
  utm_source?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  referrer_id?: string | null;
  created_at: string;
  /** Joined user info for Admin display */
  user_name?: string;
  user_email?: string;
}

export interface PublicStats {
  total_lifetime_members: number;
  total_tricks: number;
}

export interface UtmAttribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  ref?: string;
  captured_at: number;
}

export type FeedbackCategory = 'suggestion' | 'issue' | 'bug' | 'other';

export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';

export interface UserFeedback {
  id: string;
  user_id: string | null;
  sender_name: string;
  sender_email: string;
  category: FeedbackCategory;
  message: string;
  page_path: string;
  status: FeedbackStatus;
  created_at: string;
}

export type TrickFilterMode = 'all' | 'free' | 'completed';

export type PreviewRolePreset = 'guest' | 'free' | 'lifetime' | 'admin';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
