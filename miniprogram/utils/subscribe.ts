import {
  buildTemplateIds,
  templateIdFor,
  templateKeyForId,
  type TemplateKey,
  type TriggerKey,
} from '../config/subscribe-triggers';

export type GrantResult = 'accept' | 'reject' | 'ban';

export interface TemplateGrant {
  remaining: number;
  alwaysRejected: boolean;
}

export type GrantsMap = Partial<Record<TemplateKey, TemplateGrant>>;

export interface GrantsSnapshot {
  templates: GrantsMap;
  updatedAt: string;
}

export interface SubscriptionReportBody {
  trigger: string;
  results: Record<string, GrantResult>;
  ts: number;
}

export interface SubscribeResponse {
  errMsg?: string;
  errCode?: number;
  [templateId: string]: unknown;
}

export interface RequestSubscribeOptions {
  tmplIds: string[];
  success?: (result: SubscribeResponse) => void;
  fail?: (error: { errMsg?: string; errCode?: number }) => void;
}

export interface SubscribeWxApi {
  requestSubscribeMessage(options: RequestSubscribeOptions): void;
}

export type ReportFunction = (body: SubscriptionReportBody) => Promise<unknown> | unknown;

export interface RequestResult {
  outcome: 'requested' | 'blocked';
  trigger: string;
  requestedIds: string[];
  templateKeys: string[];
  blockedIds: string[];
}

export interface RequestTriggerOptions {
  closedDoor?: boolean;
  grants?: GrantsMap;
  wxApi?: SubscribeWxApi;
  report?: ReportFunction;
  now?: () => number;
  onResult?: (status: GrantResult | 'cancel' | 'error') => void;
  onError?: (message: string) => void;
}

export const ALWAYS_REJECTED_GUIDE = '你已关闭此类通知，可在设置中开启';
export const GUIDE_ACTION_TEXT = '去设置';
export const ONE_TIME_HINT = '一次性订阅：每授权一次可接收一条通知';
export const GET_SETTING_OPTIONS = { withSubscriptions: true } as const;

export function statusFromResponse(response: SubscribeResponse, templateId: string): GrantResult | 'cancel' | 'error' {
  const value = response[templateId];
  if (value === 'accept' || value === 'reject' || value === 'ban') {
    return value;
  }
  return 'error';
}

export function buildReportBody(
  trigger: string,
  requestedIds: readonly string[],
  response: SubscribeResponse,
  now: () => number = Date.now,
): SubscriptionReportBody {
  const results: Record<string, GrantResult> = {};
  for (const id of requestedIds) {
    const value = response[id];
    if (value === 'accept' || value === 'reject' || value === 'ban') {
      results[id] = value;
    }
  }
  return { trigger, results, ts: now() };
}

function safeReport(report: ReportFunction | undefined, body: SubscriptionReportBody): void {
  if (!report) {
    return;
  }
  try {
    const maybe = report(body);
    if (maybe && typeof (maybe as Promise<unknown>).catch === 'function') {
      (maybe as Promise<unknown>).catch(() => undefined);
    }
  } catch {
    // Reporting must never break the user's flow.
  }
}

/**
 * Request authorization for one trigger.
 *
 * wx.requestSubscribeMessage is invoked synchronously, before this function
 * returns. A page must call requestSubscribe directly inside its tap handler and
 * must not put an await in front of it: WeChat accepts the call only while the
 * user gesture is still active.
 */
export function requestSubscribe(trigger: TriggerKey, options: RequestTriggerOptions = {}): RequestResult {
  const requested = buildTemplateIds(trigger, { closedDoor: options.closedDoor });
  const grants = options.grants ?? {};
  const blockedIds = requested.filter((id) => {
    const key = templateKeyForId(id);
    return key ? grants[key]?.alwaysRejected === true : false;
  });
  const allowedIds = requested.filter((id) => !blockedIds.includes(id));
  const templateKeys = allowedIds.map((id) => templateKeyForId(id) ?? id);

  if (allowedIds.length === 0) {
    return { outcome: 'blocked', trigger, requestedIds: [], templateKeys: [], blockedIds };
  }

  const wxApi = options.wxApi;
  if (!wxApi) {
    throw new Error('缺少 wx.requestSubscribeMessage');
  }

  wxApi.requestSubscribeMessage({
    tmplIds: allowedIds,
    success: (response) => {
      const body = buildReportBody(trigger, allowedIds, response, options.now);
      safeReport(options.report, body);
      if (options.onResult) {
        options.onResult(statusFromResponse(response, allowedIds[0] ?? ''));
      }
    },
    fail: (error) => {
      safeReport(options.report, buildReportBody(trigger, allowedIds, {}, options.now));
      options.onError?.(error.errMsg ?? 'requestSubscribeMessage:fail');
      if (options.onResult) {
        options.onResult('cancel');
      }
    },
  });

  return { outcome: 'requested', trigger, requestedIds: allowedIds, templateKeys, blockedIds };
}

export interface RequestSingleOptions extends RequestTriggerOptions {
  templateKey: TemplateKey;
}

/**
 * Re-authorize exactly one template from the notification settings page. This
 * is intentionally separate from the six business triggers, because a settings
 * row asks for one template rather than a business combination.
 */
export function requestSingleTemplate(options: RequestSingleOptions): RequestResult {
  const templateId = templateIdFor(options.templateKey);
  const grant = options.grants?.[options.templateKey];
  if (grant?.alwaysRejected) {
    return {
      outcome: 'blocked',
      trigger: 'notify_settings',
      requestedIds: [templateId],
      templateKeys: [options.templateKey],
      blockedIds: [templateId],
    };
  }
  const wxApi = options.wxApi;
  if (!wxApi) {
    throw new Error('缺少 wx.requestSubscribeMessage');
  }
  wxApi.requestSubscribeMessage({
    tmplIds: [templateId],
    success: (response) => {
      const body = buildReportBody('notify_settings', [templateId], response, options.now);
      safeReport(options.report, body);
      options.onResult?.(statusFromResponse(response, templateId));
    },
    fail: (error) => {
      safeReport(options.report, buildReportBody('notify_settings', [templateId], {}, options.now));
      options.onError?.(error.errMsg ?? 'requestSubscribeMessage:fail');
      options.onResult?.('cancel');
    },
  });
  return {
    outcome: 'requested',
    trigger: 'notify_settings',
    requestedIds: [templateId],
    templateKeys: [options.templateKey],
    blockedIds: [],
  };
}

export function buildGuideState(blockedIds: readonly string[]): { visible: boolean; text: string; actionText: string; blockedIds: string[] } {
  return {
    visible: blockedIds.length > 0,
    text: ALWAYS_REJECTED_GUIDE,
    actionText: GUIDE_ACTION_TEXT,
    blockedIds: [...blockedIds],
  };
}
