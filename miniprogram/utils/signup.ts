import { buildGuideState, requestSubscribe, type GrantResult, type RequestResult, type TemplateGrant } from './subscribe';
import type { GrantsMap, ReportFunction, SubscribeWxApi } from './subscribe';

export interface SignupSubmitDeps {
  closedDoor: boolean;
  grants: GrantsMap;
  wxApi: SubscribeWxApi;
  report?: ReportFunction;
  submit: () => Promise<{ ticketId: string }>;
  now?: () => number;
  onResult?: (status: GrantResult | 'cancel' | 'error') => void;
  onError?: (message: string) => void;
}

export interface SignupSubmitStart {
  request: RequestResult;
  guide: ReturnType<typeof buildGuideState>;
  submitPromise: Promise<{ ticketId: string }>;
}

/**
 * Start a signup submission from a tap handler.
 *
 * Order is load-bearing: requestSubscribe runs first and calls
 * wx.requestSubscribeMessage synchronously, then the signup request starts.
 * No await or timer is allowed before the subscription call.
 */
export function beginSignupSubmit(deps: SignupSubmitDeps): SignupSubmitStart {
  const request = requestSubscribe('signup_submit', {
    closedDoor: deps.closedDoor,
    grants: deps.grants,
    wxApi: deps.wxApi,
    report: deps.report,
    now: deps.now,
    onResult: deps.onResult,
    onError: deps.onError,
  });
  const submitPromise = deps.submit();
  return { request, guide: buildGuideState(request.blockedIds), submitPromise };
}

export function demoGrants(alwaysRejected: boolean): GrantsMap {
  const normal: TemplateGrant = { remaining: 1, alwaysRejected: false };
  return {
    signup_result: { ...normal, alwaysRejected },
    review_result: { ...normal },
    waitlist_result: { ...normal, alwaysRejected },
    event_reminder: { ...normal },
    survey_invite: { ...normal },
    handoff_reply: { ...normal },
    butler_reply: { ...normal },
    post_review: { ...normal },
    deactivation_progress: { ...normal },
  };
}

