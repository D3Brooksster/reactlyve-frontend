export type EmailKind = 'reaction_ready' | 'getting_started' | 'next_surprise';
export type EmailStatus = 'on' | 'pending' | 'off' | 'blocked' | 'unknown';

export type EmailAccount = {
  id: string;
  name: string | null;
  email: string | null;
  status: EmailStatus;
  consent: 'verified' | 'none' | 'unknown';
  grantedAt: number | null;
  alertSince: string | null;
  invitation:
    'offered' | 'dismissed' | 'checking' | 'confirmed' | 'unchanged' | 'unavailable' | null;
  decidedAt: string | null;
  restriction: 'marketing' | 'all' | 'blocked' | 'provider' | 'unavailable' | null;
  stoppedAt: string | null;
  sent: number;
  failures: number;
};

type Suppressions = {
  total: number;
  unsubscribedViaEmail: number;
  hardBounce: number;
  complaint: number;
  other: number;
};

export type EmailReport = {
  asOf: string;
  enabled: boolean;
  remindersEnabled: boolean;
  testOnly: boolean;
  form: number | null;
  privacy: number | null;
  deliveries: {
    kind: EmailKind;
    sent: number;
    delivered: number;
    failed: number;
    rejected: number;
    uncertain: number;
  }[];
  unsubscribes: { marketing: number; alerts: number; total: number | null };
  total: number;
  alerts: number;
  statuses: Record<EmailStatus, number>;
  limited: boolean;
  provider: {
    sender: string;
    asOf: string;
    current: Suppressions;
    recent: Suppressions;
    undated: number;
  } | null;
};

export type EmailSearch = {
  query: string;
  status: EmailStatus | 'all';
  page: number;
};

export type EmailSearchResult = {
  accounts: EmailAccount[];
  total: number;
  page: number;
  pageSize: number;
  limited: boolean;
};
