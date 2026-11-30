import { describe, expect, it } from 'vitest';
import {
  MAX_TEMPLATES_PER_REQUEST,
  TEMPLATE_CATALOG,
  TRIGGER_RULES,
  assertTriggerRules,
  buildTemplateIds,
  type TriggerKey,
} from '../miniprogram/config/subscribe-triggers';

describe('AC1 at most three templates per request', () => {
  it('keeps every trigger at three or fewer templates', () => {
    for (const trigger of Object.keys(TRIGGER_RULES) as TriggerKey[]) {
      expect(buildTemplateIds(trigger).length).toBeLessThanOrEqual(MAX_TEMPLATES_PER_REQUEST);
      const closed = buildTemplateIds(trigger, { closedDoor: true });
      expect(closed.length).toBeLessThanOrEqual(MAX_TEMPLATES_PER_REQUEST);
    }
  });

  it('accepts the shipped configuration', () => {
    expect(() => assertTriggerRules()).not.toThrow();
  });

  it('rejects a configuration that asks for four templates', () => {
    const broken = {
      signup_submit: {
        label: 'broken',
        templates: ['signup_result', 'waitlist_result', 'event_reminder', 'survey_invite'],
      },
    };
    expect(() => assertTriggerRules(broken)).toThrow('超过 3 个模板');
  });

  it('rejects duplicate templates and unknown templates', () => {
    expect(() => assertTriggerRules({
      signup_submit: { label: 'dup', templates: ['signup_result', 'signup_result'] },
    })).toThrow('重复项');
    expect(() => assertTriggerRules({
      signup_submit: { label: 'unknown', templates: ['not_a_template'] },
    })).toThrow('未知模板');
  });

  it('keeps the catalog complete', () => {
    expect(TEMPLATE_CATALOG).toHaveLength(9);
    expect(new Set(TEMPLATE_CATALOG.map((item) => item.name)).size).toBe(9);
  });
});

