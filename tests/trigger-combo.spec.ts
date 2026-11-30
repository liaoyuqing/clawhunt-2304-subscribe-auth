import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_CATALOG,
  TRIGGER_RULES,
  buildTemplateIds,
  templateKeyForId,
  type TriggerKey,
} from '../miniprogram/config/subscribe-triggers';
import { beginSignupSubmit } from '../miniprogram/utils/signup';
import { requestSubscribe, type RequestSubscribeOptions, type SubscribeResponse, type SubscribeWxApi } from '../miniprogram/utils/subscribe';

const EXPECTED: Record<string, string[]> = {
  signup_submit: ['TMPL_SIGNUP_RESULT', 'TMPL_WAITLIST_RESULT'],
  ticket_reminder: ['TMPL_EVENT_REMINDER', 'TMPL_SURVEY_INVITE'],
  handoff_submit: ['TMPL_HANDOFF_REPLY'],
  butler_chat: ['TMPL_BUTLER_REPLY'],
  post_publish: ['TMPL_POST_REVIEW'],
  deactivation_submit: ['TMPL_DEACTIVATION_PROGRESS'],
};

function fakeWx(response: SubscribeResponse = {}): SubscribeWxApi & { calls: RequestSubscribeOptions[] } {
  const calls: RequestSubscribeOptions[] = [];
  return {
    calls,
    requestSubscribeMessage(options: RequestSubscribeOptions) {
      calls.push(options);
      options.success?.(response);
    },
  };
}

function statusFor(ids: string[], accept: string[]): SubscribeResponse {
  const response: SubscribeResponse = {};
  for (const id of ids) {
    response[id] = accept.includes(id) ? 'accept' : 'reject';
  }
  return response;
}

describe('AC1 six trigger template combinations', () => {
  it('maps every trigger to the documented template ids', () => {
    for (const trigger of Object.keys(EXPECTED) as TriggerKey[]) {
      const wx = fakeWx(statusFor(EXPECTED[trigger], EXPECTED[trigger]));
      const result = requestSubscribe(trigger, { wxApi: wx });
      expect(result.outcome).toBe('requested');
      expect(wx.calls).toHaveLength(1);
      expect(wx.calls[0]?.tmplIds).toEqual(EXPECTED[trigger]);
      expect(wx.calls[0]?.tmplIds).toEqual(buildTemplateIds(trigger));
      for (const id of wx.calls[0]?.tmplIds ?? []) {
        expect(templateKeyForId(id)).not.toBeNull();
      }
    }
  });

  it('swaps signup result for review result in a closed-door signup', () => {
    const ids = buildTemplateIds('signup_submit', { closedDoor: true });
    expect(ids).toEqual(['TMPL_REVIEW_RESULT', 'TMPL_WAITLIST_RESULT']);
    const wx = fakeWx(statusFor(ids, ids));
    requestSubscribe('signup_submit', { closedDoor: true, wxApi: wx });
    expect(wx.calls[0]?.tmplIds).toEqual(ids);
  });

  it('requests authorization before starting the signup request', () => {
    const order: string[] = [];
    const wx: SubscribeWxApi = {
      requestSubscribeMessage() {
        order.push('subscribe');
      },
    };
    const start = beginSignupSubmit({
      closedDoor: false,
      grants: {},
      wxApi: wx,
      submit: () => {
        order.push('submit');
        return Promise.resolve({ ticketId: 'T-1' });
      },
    });
    expect(order).toEqual(['subscribe', 'submit']);
    expect(start.request.requestedIds).toHaveLength(2);
  });

  it('only uses templates from the catalog', () => {
    const catalogKeys = new Set<string>(TEMPLATE_CATALOG.map((item) => item.key));
    const rules = Object.values(TRIGGER_RULES) as Array<{ templates: readonly string[]; closedDoorTemplates?: readonly string[] }>;
    for (const rule of rules) {
      for (const id of [...rule.templates, ...(rule.closedDoorTemplates ?? [])]) {
        expect(catalogKeys.has(id)).toBe(true);
      }
    }
  });
});

