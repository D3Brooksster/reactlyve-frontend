export type EmailKind = 'reaction_ready' | 'getting_started' | 'next_surprise';

export type EmailAccount = {
  id: string;
  alertSince: string | null;
  invitation:
    'offered' | 'dismissed' | 'checking' | 'confirmed' | 'unchanged' | 'unavailable' | null;
  decidedAt: string | null;
  restriction: 'marketing' | 'all' | 'blocked' | 'unavailable' | null;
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
  unsubscribes: { marketing: number; alerts: number };
  accounts: EmailAccount[];
  provider: {
    sender: string;
    asOf: string;
    current: Suppressions;
    recent: Suppressions;
    undated: number;
  } | null;
};

export type ConsentReport = {
  asOf: string;
  limited: boolean;
  decisions: Record<
    string,
    {
      consent: 'verified' | 'none' | 'unknown';
      grantedAt: number | null;
    }
  >;
};
