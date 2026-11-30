/**
 * Single source of truth for the nine notification templates and the six
 * business triggers that request them.
 *
 * The TMPL_* values are local template codes for the test account. Replace them
 * with the template ids issued by the WeChat subscription-message console when
 * connecting a real account. Business code never invents ids at the call site.
 */

export const TEMPLATE_CATALOG = [
  { key: 'signup_result', name: '报名结果', purpose: '报名成功或报名结果通知', templateId: 'TMPL_SIGNUP_RESULT' },
  { key: 'review_result', name: '审核结果', purpose: '闭门会报名审核结论', templateId: 'TMPL_REVIEW_RESULT' },
  { key: 'waitlist_result', name: '候补结果', purpose: '候补转正或候补未成功', templateId: 'TMPL_WAITLIST_RESULT' },
  { key: 'event_reminder', name: '活动提醒', purpose: '活动开始前的提醒', templateId: 'TMPL_EVENT_REMINDER' },
  { key: 'survey_invite', name: '问卷邀请', purpose: '活动后的问卷邀请', templateId: 'TMPL_SURVEY_INVITE' },
  { key: 'handoff_reply', name: '人工回复', purpose: '人工客服回复通知', templateId: 'TMPL_HANDOFF_REPLY' },
  { key: 'butler_reply', name: '管家回复', purpose: '管家对话回复通知', templateId: 'TMPL_BUTLER_REPLY' },
  { key: 'post_review', name: '动态审核结果', purpose: '社区动态审核结论', templateId: 'TMPL_POST_REVIEW' },
  { key: 'deactivation_progress', name: '注销进度', purpose: '账号注销处理进度', templateId: 'TMPL_DEACTIVATION_PROGRESS' },
] as const;

export type TemplateKey = (typeof TEMPLATE_CATALOG)[number]['key'];

export interface TemplateDefinition {
  readonly key: string;
  readonly name: string;
  readonly purpose: string;
  readonly templateId: string;
}

export interface TriggerRule {
  readonly label: string;
  readonly templates: readonly string[];
  readonly closedDoorTemplates?: readonly string[];
}

export type TriggerKey =
  | 'signup_submit'
  | 'ticket_reminder'
  | 'handoff_submit'
  | 'butler_chat'
  | 'post_publish'
  | 'deactivation_submit';

export const TRIGGER_RULES = {
  signup_submit: {
    label: '报名提交',
    templates: ['signup_result', 'waitlist_result'],
    closedDoorTemplates: ['review_result', 'waitlist_result'],
  },
  ticket_reminder: {
    label: '电子票开启活动提醒',
    templates: ['event_reminder', 'survey_invite'],
  },
  handoff_submit: {
    label: '转人工提交',
    templates: ['handoff_reply'],
  },
  butler_chat: {
    label: '管家对话',
    templates: ['butler_reply'],
  },
  post_publish: {
    label: '发布动态',
    templates: ['post_review'],
  },
  deactivation_submit: {
    label: '提交注销',
    templates: ['deactivation_progress'],
  },
} as const satisfies Record<TriggerKey, TriggerRule>;

export const TRIGGER_KEYS: readonly TriggerKey[] = [
  'signup_submit',
  'ticket_reminder',
  'handoff_submit',
  'butler_chat',
  'post_publish',
  'deactivation_submit',
];

export const MAX_TEMPLATES_PER_REQUEST = 3;

export function templateDefinition(key: string, catalog: readonly TemplateDefinition[] = TEMPLATE_CATALOG): TemplateDefinition {
  const found = catalog.find((item) => item.key === key);
  if (!found) {
    throw new Error('未知通知模板: ' + key);
  }
  return found;
}

export function templateIdFor(key: string, catalog: readonly TemplateDefinition[] = TEMPLATE_CATALOG): string {
  return templateDefinition(key, catalog).templateId;
}

export function templateKeyForId(templateId: string, catalog: readonly TemplateDefinition[] = TEMPLATE_CATALOG): TemplateKey | null {
  const found = catalog.find((item) => item.templateId === templateId);
  return found ? (found.key as TemplateKey) : null;
}

/**
 * Resolve a trigger to the template ids that must be requested. Closed-door
 * signups replace the ordinary signup result with the review result while
 * keeping the waitlist result. The returned array is a fresh copy.
 */
export function buildTemplateIds(
  trigger: TriggerKey,
  options: { closedDoor?: boolean } = {},
  rules: Record<string, TriggerRule> = TRIGGER_RULES,
  catalog: readonly TemplateDefinition[] = TEMPLATE_CATALOG,
): string[] {
  const rule = rules[trigger];
  if (!rule) {
    throw new Error('未知订阅触发点: ' + trigger);
  }
  const keys = options.closedDoor && rule.closedDoorTemplates ? rule.closedDoorTemplates : rule.templates;
  return keys.map((key) => templateIdFor(key, catalog));
}

/**
 * Fail fast when a configuration edit would request more than three templates,
 * reference an unknown template, duplicate a template, or leave a catalog entry
 * unreachable. This is called on module load and can be called by tests with a
 * deliberately broken configuration.
 */
export function assertTriggerRules(
  rules: Record<string, TriggerRule> = TRIGGER_RULES,
  catalog: readonly TemplateDefinition[] = TEMPLATE_CATALOG,
): void {
  const catalogKeys = catalog.map((item) => item.key);
  if (new Set(catalogKeys).size !== catalogKeys.length) {
    throw new Error('通知模板 key 重复');
  }
  const ids = catalog.map((item) => item.templateId);
  if (new Set(ids).size !== ids.length) {
    throw new Error('通知模板 id 重复');
  }
  const used = new Set<string>();
  for (const trigger of Object.keys(rules)) {
    const rule = rules[trigger];
    const groups = [rule.templates, rule.closedDoorTemplates].filter((group): group is readonly string[] => Boolean(group));
    for (const group of groups) {
      if (group.length === 0) {
        throw new Error('触发点 ' + trigger + ' 的模板组合为空');
      }
      if (group.length > MAX_TEMPLATES_PER_REQUEST) {
        throw new Error('触发点 ' + trigger + ' 一次请求超过 ' + MAX_TEMPLATES_PER_REQUEST + ' 个模板');
      }
      if (new Set(group).size !== group.length) {
        throw new Error('触发点 ' + trigger + ' 的模板组合存在重复项');
      }
      for (const key of group) {
        if (!catalogKeys.includes(key)) {
          throw new Error('触发点 ' + trigger + ' 引用了未知模板 ' + key);
        }
        used.add(key);
      }
    }
  }
  for (const key of catalogKeys) {
    if (!used.has(key)) {
      throw new Error('模板 ' + key + ' 没有被任何触发点使用');
    }
  }
}

assertTriggerRules();
