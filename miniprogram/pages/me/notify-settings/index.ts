import { subscriptionApi } from '../../../services/subscriptions';
import {
  ALWAYS_REJECTED_GUIDE,
  GET_SETTING_OPTIONS,
  GUIDE_ACTION_TEXT,
  ONE_TIME_HINT,
  buildGuideState,
  requestSingleTemplate,
  type GrantsMap,
  type SubscribeWxApi,
} from '../../../utils/subscribe';
import {
  MASTER_OFF_HINT,
  buildSettingsView,
  incrementGrant,
  parseMasterSwitch,
  type NotificationRow,
  type SubscriptionSettingResult,
} from '../../../utils/settings';
import type { TemplateKey } from '../../../config/subscribe-triggers';

interface PageData {
  demo: string;
  grants: GrantsMap;
  rows: NotificationRow[];
  masterEnabled: boolean;
  masterText: string;
  masterOffHint: string;
  guideVisible: boolean;
  guideText: string;
  guideActionText: string;
  oneTimeHint: string;
  loading: boolean;
  error: string;
  resubscribingKey: string;
  lastReportText: string;
  loaded: boolean;
}

Page<PageData, WechatMiniprogram.Page.CustomOption>({
  data: {
    demo: '',
    grants: {},
    rows: [],
    masterEnabled: true,
    masterText: '已开启',
    masterOffHint: MASTER_OFF_HINT,
    guideVisible: false,
    guideText: ALWAYS_REJECTED_GUIDE,
    guideActionText: GUIDE_ACTION_TEXT,
    oneTimeHint: ONE_TIME_HINT,
    loading: true,
    error: '',
    resubscribingKey: '',
    lastReportText: '',
    loaded: false,
  },

  onLoad(options: Record<string, unknown>) {
    const demo = typeof options.demo === 'string' ? options.demo : '';
    this.setData({ demo });
    this.loadAll();
  },

  onShow() {
    if (this.data.loaded) {
      this.refreshMasterSwitch();
    }
  },

  loadAll() {
    this.setData({ loading: true, error: '' });
    Promise.all([
      subscriptionApi.getGrants({ demo: this.data.demo }),
      this.readSetting(),
    ])
      .then(([snapshot, setting]) => {
        const masterEnabled = parseMasterSwitch(setting);
        this.applyGrants(snapshot.templates, masterEnabled);
        this.setData({ loading: false, loaded: true });
      })
      .catch(() => {
        this.setData({ loading: false, error: '通知配置读取失败，请稍后重试' });
      });
  },

  readSetting(): Promise<SubscriptionSettingResult | undefined> {
    return new Promise((resolve) => {
      wx.getSetting({
        ...GET_SETTING_OPTIONS,
        success: (result) => resolve(result as unknown as SubscriptionSettingResult),
        fail: () => resolve(undefined),
      });
    });
  },

  refreshMasterSwitch() {
    this.readSetting().then((setting: SubscriptionSettingResult | undefined) => {
      const masterEnabled = parseMasterSwitch(setting);
      this.setData({
        masterEnabled,
        masterText: masterEnabled ? '已开启' : '已关闭',
      });
    });
  },

  applyGrants(grants: GrantsMap, masterEnabled: boolean) {
    const view = buildSettingsView(grants, masterEnabled);
    this.setData({
      grants,
      rows: view.rows,
      masterEnabled: view.masterEnabled,
      masterText: view.masterText,
      guideVisible: view.guideVisible,
    });
  },

  onResubscribe(event: WechatMiniprogram.BaseEvent) {
    const key = String(event.currentTarget.dataset.key || '') as TemplateKey;
    if (!key) {
      return;
    }
    this.setData({ resubscribingKey: key });
    const result = requestSingleTemplate({
      templateKey: key,
      grants: this.data.grants,
      wxApi: wx as unknown as SubscribeWxApi,
      report: (body) => subscriptionApi.reportGrants(body),
      onResult: (status) => {
        if (status === 'accept') {
          const next = incrementGrant(this.data.grants, key);
          this.applyGrants(next, this.data.masterEnabled);
          this.setData({ lastReportText: '已重新授权 1 次，剩余次数已更新' });
          this.refreshGrants();
        } else if (status === 'reject' || status === 'ban') {
          this.setData({ lastReportText: status === 'ban' ? '该通知已被长期关闭，请前往微信设置开启' : '你拒绝了本次授权' });
        } else {
          this.setData({ lastReportText: '未完成授权，可稍后重试' });
        }
        this.setData({ resubscribingKey: '' });
      },
    });
    if (result.outcome === 'blocked') {
      const guide = buildGuideState(result.blockedIds);
      this.setData({
        guideVisible: guide.visible,
        guideText: guide.text,
        resubscribingKey: '',
        lastReportText: '该通知已长期关闭，请前往微信设置开启',
      });
    }
  },

  refreshGrants() {
    subscriptionApi.getGrants({ demo: this.data.demo }).then((snapshot) => {
      this.applyGrants(snapshot.templates, this.data.masterEnabled);
    });
  },

  onOpenSetting() {
    wx.openSetting({
      withSubscriptions: true,
      success: (result) => {
        const masterEnabled = parseMasterSwitch(result as unknown as SubscriptionSettingResult);
        this.setData({
          masterEnabled,
          masterText: masterEnabled ? '已开启' : '已关闭',
        });
      },
    });
  },

  onGuideAction() {
    this.onOpenSetting();
  },
});

