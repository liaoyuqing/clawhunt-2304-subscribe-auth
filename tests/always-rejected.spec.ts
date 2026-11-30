import { describe, expect, it } from 'vitest';
import {
  ALWAYS_REJECTED_GUIDE,
  buildGuideState,
  requestSubscribe,
  type GrantsMap,
  type RequestSubscribeOptions,
  type SubscribeWxApi,
} from '../miniprogram/utils/subscribe';

function spyWx(): SubscribeWxApi & { calls: RequestSubscribeOptions[] } {
  const calls: RequestSubscribeOptions[] = [];
  return {
    calls,
    requestSubscribeMessage(options: RequestSubscribeOptions) {
      calls.push(options);
      options.success?.({ TMPL_WAITLIST_RESULT: 'accept' });
    },
  };
}

const BOTH_REJECTED: GrantsMap = {
  signup_result: { remaining: 1, alwaysRejected: true },
  waitlist_result: { remaining: 1, alwaysRejected: true },
};

describe('AC2 always_rejected templates are never requested', () => {
  it('does not call wx.requestSubscribeMessage when every template is blocked', () => {
    const wx = spyWx();
    const result = requestSubscribe('signup_submit', { grants: BOTH_REJECTED, wxApi: wx });
    expect(wx.calls).toHaveLength(0);
    expect(result.outcome).toBe('blocked');
    expect(result.requestedIds).toEqual([]);
    expect(result.blockedIds).toEqual(['TMPL_SIGNUP_RESULT', 'TMPL_WAITLIST_RESULT']);
  });

  it('shows the exact guidance text and action', () => {
    const guide = buildGuideState(['TMPL_SIGNUP_RESULT']);
    expect(guide.visible).toBe(true);
    expect(guide.text).toBe('你已关闭此类通知，可在设置中开启');
    expect(guide.text).toBe(ALWAYS_REJECTED_GUIDE);
    expect(guide.actionText).toBe('去设置');
    expect(guide.blockedIds).toEqual(['TMPL_SIGNUP_RESULT']);
  });

  it('does not report a grant result when nothing was requested', () => {
    const reports: unknown[] = [];
    const wx = spyWx();
    requestSubscribe('signup_submit', {
      grants: BOTH_REJECTED,
      wxApi: wx,
      report: (body) => { reports.push(body); },
    });
    expect(wx.calls).toHaveLength(0);
    expect(reports).toHaveLength(0);
  });

  it('drops only the blocked template from a mixed combination', () => {
    const wx = spyWx();
    const grants: GrantsMap = { signup_result: { remaining: 1, alwaysRejected: true } };
    const result = requestSubscribe('signup_submit', { grants, wxApi: wx });
    expect(result.outcome).toBe('requested');
    expect(result.blockedIds).toEqual(['TMPL_SIGNUP_RESULT']);
    expect(wx.calls).toHaveLength(1);
    expect(wx.calls[0]?.tmplIds).toEqual(['TMPL_WAITLIST_RESULT']);
  });

  it('hides the guide when no template is blocked', () => {
    expect(buildGuideState([]).visible).toBe(false);
    const wx = spyWx();
    const result = requestSubscribe('signup_submit', {
      grants: { signup_result: { remaining: 2, alwaysRejected: false } },
      wxApi: wx,
    });
    expect(result.outcome).toBe('requested');
    expect(wx.calls).toHaveLength(1);
  });
});

