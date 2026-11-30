import { TEMPLATE_CATALOG, type TemplateDefinition, type TemplateKey } from '../config/subscribe-triggers';
import type { GrantsMap, TemplateGrant } from './subscribe';

export interface NotificationRow {
  key: TemplateKey;
  name: string;
  purpose: string;
  remaining: number;
  remainingText: string;
  buttonText: string;
  alwaysRejected: boolean;
  templateId: string;
}

export interface SettingsView {
  rows: NotificationRow[];
  masterEnabled: boolean;
  masterText: string;
  guideVisible: boolean;
  rejectedCount: number;
}

export interface SubscriptionSettingResult {
  subscriptionsSetting?: {
    mainSwitch?: boolean;
    itemSettings?: Record<string, string>;
  };
}

export const MASTER_ON_TEXT = '已开启';
export const MASTER_OFF_TEXT = '已关闭';
export const MASTER_OFF_HINT = '订阅消息总开关已关闭，开启后才能收到通知';

export function formatRemaining(remaining: number): string {
  if (!Number.isFinite(remaining) || remaining <= 0) {
    return '已用完';
  }
  return '剩余 ' + Math.floor(remaining) + ' 次';
}

export function buttonTextFor(remaining: number): string {
  return remaining > 0 ? '再订阅一次' : '重新授权';
}

export function buildNotificationRows(
  grants: GrantsMap,
  catalog: readonly TemplateDefinition[] = TEMPLATE_CATALOG,
): NotificationRow[] {
  return catalog.map((item) => {
    const grant: TemplateGrant = grants[item.key as TemplateKey] ?? { remaining: 0, alwaysRejected: false };
    return {
      key: item.key as TemplateKey,
      name: item.name,
      purpose: item.purpose,
      remaining: grant.remaining,
      remainingText: formatRemaining(grant.remaining),
      buttonText: buttonTextFor(grant.remaining),
      alwaysRejected: grant.alwaysRejected,
      templateId: item.templateId,
    };
  });
}

export function countAlwaysRejected(grants: GrantsMap): number {
  return Object.values(grants).filter((grant) => grant?.alwaysRejected === true).length;
}

export function parseMasterSwitch(result: SubscriptionSettingResult | undefined): boolean {
  return result?.subscriptionsSetting?.mainSwitch !== false;
}

export function buildSettingsView(grants: GrantsMap, masterEnabled: boolean): SettingsView {
  const rejectedCount = countAlwaysRejected(grants);
  return {
    rows: buildNotificationRows(grants),
    masterEnabled,
    masterText: masterEnabled ? MASTER_ON_TEXT : MASTER_OFF_TEXT,
    guideVisible: rejectedCount > 0,
    rejectedCount,
  };
}

export function incrementGrant(grants: GrantsMap, key: TemplateKey): GrantsMap {
  const current = grants[key] ?? { remaining: 0, alwaysRejected: false };
  return {
    ...grants,
    [key]: { ...current, remaining: current.remaining + 1 },
  };
}

