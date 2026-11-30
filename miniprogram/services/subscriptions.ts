import { mockSubscriptions } from '../mock/subscriptions';
import type { GrantsSnapshot, SubscriptionReportBody } from '../utils/subscribe';

/**
 * The only server boundary for this module. Replace the three methods with
 * wx.request calls when the platform endpoint is available; pages and tests
 * do not change.
 */
export const subscriptionApi = {
  getGrants(options: { demo?: string } = {}): Promise<GrantsSnapshot> {
    return mockSubscriptions.getGrants(options);
  },
  reportGrants(body: SubscriptionReportBody): Promise<{ ok: true }> {
    return mockSubscriptions.reportGrants(body);
  },
  submitSignup(payload: { eventTitle: string; closedDoor: boolean }): Promise<{ ticketId: string }> {
    return mockSubscriptions.submitSignup(payload);
  },
};

