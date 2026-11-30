import { describe, expect, it } from 'vitest';
import { TEMPLATE_CATALOG, type TemplateKey } from '../miniprogram/config/subscribe-triggers';
import {
  MASTER_OFF_HINT,
  buildSettingsView,
  buttonTextFor,
  formatRemaining,
  incrementGrant,
} from '../miniprogram/utils/settings';
import type { GrantsMap } from '../miniprogram/utils/subscribe';

function allGrants(): GrantsMap {
  const grants: GrantsMap = {};
  for (const item of TEMPLATE_CATALOG) {
    grants[item.key as TemplateKey] = { remaining: 1, alwaysRejected: false };
  }
  return grants;
}

describe('AC4 notification settings list', () => {
  it('renders all nine templates in catalog order', () => {
    const view = buildSettingsView(allGrants(), true);
    expect(view.rows).toHaveLength(9);
    expect(view.rows.map((row) => row.name)).toEqual([
      '报名结果',
      '审核结果',
      '候补结果',
      '活动提醒',
      '问卷邀请',
      '人工回复',
      '管家回复',
      '动态审核结果',
      '注销进度',
    ]);
  });

  it('shows each remaining count and the re-subscribe action', () => {
    const grants = allGrants();
    grants.butler_reply = { remaining: 0, alwaysRejected: false };
    grants.event_reminder = { remaining: 3, alwaysRejected: false };
    const view = buildSettingsView(grants, true);
    const butler = view.rows.find((row) => row.key === 'butler_reply');
    const reminder = view.rows.find((row) => row.key === 'event_reminder');
    expect(butler?.remainingText).toBe('已用完');
    expect(butler?.buttonText).toBe('重新授权');
    expect(reminder?.remainingText).toBe('剩余 3 次');
    expect(reminder?.buttonText).toBe('再订阅一次');
    expect(view.rows.every((row) => row.buttonText.length > 0)).toBe(true);
  });

  it('formats remaining counts without inventing a subscription', () => {
    expect(formatRemaining(0)).toBe('已用完');
    expect(formatRemaining(1)).toBe('剩余 1 次');
    expect(buttonTextFor(1)).toBe('再订阅一次');
    expect(buttonTextFor(0)).toBe('重新授权');
  });

  it('increments one template without touching the others', () => {
    const grants = allGrants();
    const next = incrementGrant(grants, 'butler_reply');
    expect(next.butler_reply?.remaining).toBe(2);
    expect(next.signup_result?.remaining).toBe(1);
    expect(grants.butler_reply?.remaining).toBe(1);
  });

  it('shows the always-rejected guide only when a template is blocked', () => {
    const grants = allGrants();
    expect(buildSettingsView(grants, true).guideVisible).toBe(false);
    grants.post_review = { remaining: 2, alwaysRejected: true };
    const view = buildSettingsView(grants, true);
    expect(view.guideVisible).toBe(true);
    expect(view.rejectedCount).toBe(1);
    expect(view.rows.find((row) => row.key === 'post_review')?.alwaysRejected).toBe(true);
  });

  it('carries the master-off hint', () => {
    const view = buildSettingsView(allGrants(), false);
    expect(view.masterEnabled).toBe(false);
    expect(view.masterText).toBe('已关闭');
    expect(MASTER_OFF_HINT).toBe('订阅消息总开关已关闭，开启后才能收到通知');
  });
});

