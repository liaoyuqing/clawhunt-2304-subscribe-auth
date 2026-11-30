import { describe, expect, it } from 'vitest';
import { buildReportBody, requestSubscribe, type SubscriptionReportBody, type SubscribeWxApi } from '../miniprogram/utils/subscribe';

describe('AC3 report body matches the wx callback', () => {
  it('copies accept/reject/ban per requested template', () => {
    const ids = ['TMPL_SIGNUP_RESULT', 'TMPL_WAITLIST_RESULT'];
    const body = buildReportBody('signup_submit', ids, {
      TMPL_SIGNUP_RESULT: 'accept',
      TMPL_WAITLIST_RESULT: 'reject',
    }, () => 1700000000000);
    expect(body).toEqual({
      trigger: 'signup_submit',
      results: { TMPL_SIGNUP_RESULT: 'accept', TMPL_WAITLIST_RESULT: 'reject' },
      ts: 1700000000000,
    });
  });

  it('drops template ids that the callback did not answer', () => {
    const body = buildReportBody('ticket_reminder', ['TMPL_EVENT_REMINDER', 'TMPL_SURVEY_INVITE'], {
      TMPL_EVENT_REMINDER: 'accept',
      TMPL_OTHER: 'accept',
    });
    expect(body.results).toEqual({ TMPL_EVENT_REMINDER: 'accept' });
    expect(body.results).not.toHaveProperty('TMPL_SURVEY_INVITE');
    expect(body.results).not.toHaveProperty('TMPL_OTHER');
  });

  it('sends the same body that the callback produced', () => {
    const reports: SubscriptionReportBody[] = [];
    const wx: SubscribeWxApi = {
      requestSubscribeMessage(options) {
        options.success?.({ TMPL_POST_REVIEW: 'ban' });
      },
    };
    requestSubscribe('post_publish', {
      wxApi: wx,
      now: () => 123,
      report: (body) => { reports.push(body); },
    });
    expect(reports).toEqual([{
      trigger: 'post_publish',
      results: { TMPL_POST_REVIEW: 'ban' },
      ts: 123,
    }]);
  });

  it('reports an empty result set when the dialog fails or is cancelled', () => {
    const reports: SubscriptionReportBody[] = [];
    const wx: SubscribeWxApi = {
      requestSubscribeMessage(options) {
        options.fail?.({ errMsg: 'requestSubscribeMessage:fail cancel' });
      },
    };
    let callback = '';
    requestSubscribe('handoff_submit', {
      wxApi: wx,
      now: () => 456,
      report: (body) => { reports.push(body); },
      onResult: (status) => { callback = status; },
    });
    expect(reports).toEqual([{ trigger: 'handoff_submit', results: {}, ts: 456 }]);
    expect(callback).toBe('cancel');
  });
});

