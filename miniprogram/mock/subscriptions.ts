import type { TemplateKey } from '../config/subscribe-triggers';
import type { GrantsMap, GrantsSnapshot, SubscriptionReportBody } from '../utils/subscribe';

const DEFAULT_GRANTS: GrantsMap = {
  signup_result: { remaining: 2, alwaysRejected: false },
  review_result: { remaining: 1, alwaysRejected: false },
  waitlist_result: { remaining: 1, alwaysRejected: false },
  event_reminder: { remaining: 2, alwaysRejected: false },
  survey_invite: { remaining: 1, alwaysRejected: false },
  handoff_reply: { remaining: 1, alwaysRejected: false },
  butler_reply: { remaining: 0, alwaysRejected: false },
  post_review: { remaining: 1, alwaysRejected: false },
  deactivation_progress: { remaining: 1, alwaysRejected: false },
};

let grantsState: GrantsMap = clone(DEFAULT_GRANTS);
const reports: SubscriptionReportBody[] = [];

function clone(grants: GrantsMap): GrantsMap {
  const next: GrantsMap = {};
  for (const key of Object.keys(grants) as TemplateKey[]) {
    const grant = grants[key];
    if (grant) {
      next[key] = { ...grant };
    }
  }
  return next;
}

export interface GetGrantsOptions {
  demo?: string;
}

export const mockSubscriptions = {
  reset(): void {
    grantsState = clone(DEFAULT_GRANTS);
    reports.length = 0;
  },

  getGrants(options: GetGrantsOptions = {}): Promise<GrantsSnapshot> {
    const snapshot = clone(grantsState);
    if (options.demo === 'alwaysRejected') {
      snapshot.signup_result = { remaining: snapshot.signup_result?.remaining ?? 0, alwaysRejected: true };
      snapshot.waitlist_result = { remaining: snapshot.waitlist_result?.remaining ?? 0, alwaysRejected: true };
    }
    return Promise.resolve({ templates: snapshot, updatedAt: '2026-11-30T12:00:00.000Z' });
  },

  reportGrants(body: SubscriptionReportBody): Promise<{ ok: true }> {
    reports.push({ trigger: body.trigger, results: { ...body.results }, ts: body.ts });
    console.info('[subscriptions] POST /api/mini/subscriptions/grants ' + JSON.stringify(body));
    return Promise.resolve({ ok: true });
  },

  getReports(): SubscriptionReportBody[] {
    return reports.map((item) => ({ trigger: item.trigger, results: { ...item.results }, ts: item.ts }));
  },

  submitSignup(payload: { eventTitle: string; closedDoor: boolean }): Promise<{ ticketId: string }> {
    console.info('[signup] submit ' + JSON.stringify(payload));
    return Promise.resolve({ ticketId: 'SIGN-2304-0001' });
  },
};

