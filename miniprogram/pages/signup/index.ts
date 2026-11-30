import { subscriptionApi } from '../../services/subscriptions';
import { beginSignupSubmit, demoGrants, type SignupSubmitStart } from '../../utils/signup';
import {
  ALWAYS_REJECTED_GUIDE,
  GUIDE_ACTION_TEXT,
  type GrantResult,
  type GrantsMap,
  type RequestSubscribeOptions,
  type SubscribeWxApi,
  type SubscribeResponse,
} from '../../utils/subscribe';
import { TEMPLATE_CATALOG } from '../../config/subscribe-triggers';

interface PageData {
  demo: string;
  demoAuth: boolean;
  demoAuthVisible: boolean;
  demoAuthTitles: string;
  demoAuthNote: string;
  eventTitle: string;
  closedDoor: boolean;
  grants: GrantsMap;
  submitting: boolean;
  ticketId: string;
  requestedText: string;
  subscribeStatus: string;
  subscribeError: string;
  guideVisible: boolean;
  guideText: string;
  guideActionText: string;
}

let pendingDemoOptions: RequestSubscribeOptions | null = null;

function statusText(status: GrantResult | 'cancel' | 'error'): string {
  if (status === 'accept') {
    return '已允许本次订阅';
  }
  if (status === 'reject') {
    return '已拒绝本次订阅';
  }
  if (status === 'ban') {
    return '该模板已被长期关闭';
  }
  if (status === 'cancel') {
    return '已取消授权弹窗';
  }
  return '授权弹窗调用失败';
}

Page<PageData, WechatMiniprogram.Page.CustomOption>({
  data: {
    demo: '',
    demoAuth: false,
    demoAuthVisible: false,
    demoAuthTitles: '',
    demoAuthNote: '授权面板为演示适配器（模拟器取证用，非微信官方弹窗）',
    eventTitle: '城市夜跑·周末场',
    closedDoor: false,
    grants: {},
    submitting: false,
    ticketId: '',
    requestedText: '',
    subscribeStatus: '',
    subscribeError: '',
    guideVisible: false,
    guideText: ALWAYS_REJECTED_GUIDE,
    guideActionText: GUIDE_ACTION_TEXT,
  },

  onLoad(options: Record<string, unknown>) {
    const demo = typeof options.demo === 'string' ? options.demo : '';
    const closedDoor = options.closedDoor === '1';
    const demoAuth = options.demoAuth === '1';
    this.setData({ demo, closedDoor, demoAuth });
    if (demo === 'alwaysRejected') {
      this.setData({ grants: demoGrants(true) });
      return;
    }
    subscriptionApi.getGrants().then((snapshot) => {
      this.setData({ grants: snapshot.templates });
    });
  },

  onClosedDoorChange(event: WechatMiniprogram.SwitchChange) {
    this.setData({ closedDoor: event.detail.value });
  },

  /**
   * Demo authorization adapter used only when the page is opened with
   * demoAuth=1 in the simulator, where the real wx.requestSubscribeMessage
   * cannot render because the test account has no subscription template.
   * It keeps the same request/response contract as the official API.
   */
  buildDemoWxApi(): SubscribeWxApi {
    return {
      requestSubscribeMessage: (options: RequestSubscribeOptions) => {
        const titles = options.tmplIds
          .map((id) => {
            const found = TEMPLATE_CATALOG.find((item) => item.templateId === id);
            return found ? found.name : id;
          })
          .join('、');
        this.setData({ demoAuthVisible: true, demoAuthTitles: titles });
        pendingDemoOptions = options;
      },
    };
  },

  onDemoAuthAccept() {
    const options = pendingDemoOptions;
    if (!options) {
      return;
    }
    const response: SubscribeResponse = {};
    for (const id of options.tmplIds) {
      response[id] = 'accept';
    }
    this.setData({ demoAuthVisible: false });
    pendingDemoOptions = null;
    options.success?.(response);
  },

  onDemoAuthReject() {
    const options = this.demoOptions;
    if (!options) {
      return;
    }
    const response: SubscribeResponse = {};
    for (const id of options.tmplIds) {
      response[id] = 'reject';
    }
    this.setData({ demoAuthVisible: false });
    this.demoOptions = null;
    options.success?.(response);
  },

  onSubmit() {
    if (this.data.submitting) {
      return;
    }
    this.setData({ submitting: true, subscribeStatus: '', subscribeError: '', ticketId: '' });
    const wxApi = this.data.demoAuth
      ? this.buildDemoWxApi()
      : (wx as unknown as SubscribeWxApi);
    const start: SignupSubmitStart = beginSignupSubmit({
      closedDoor: this.data.closedDoor,
      grants: this.data.grants,
      wxApi,
      report: (body) => subscriptionApi.reportGrants(body),
      submit: () => subscriptionApi.submitSignup({
        eventTitle: this.data.eventTitle,
        closedDoor: this.data.closedDoor,
      }),
      onResult: (status) => {
        this.setData({ subscribeStatus: statusText(status) });
      },
      onError: (message) => {
        console.error('[subscribe] requestSubscribeMessage failed: ' + message);
        this.setData({ subscribeError: message });
      },
    });
    const templateText = start.request.templateKeys.join(' + ');
    this.setData({
      requestedText: templateText,
      guideVisible: start.guide.visible,
      guideText: start.guide.text,
      subscribeStatus: statusText(start.request.outcome === 'blocked' ? 'ban' : 'cancel'),
    });
    start.submitPromise
      .then((result) => {
        this.setData({ submitting: false, ticketId: result.ticketId });
      })
      .catch(() => {
        this.setData({ submitting: false, subscribeStatus: '报名提交失败，请重试' });
      });
  },

  onOpenSetting() {
    wx.openSetting({ withSubscriptions: true });
  },

  onOpenSettingsPage() {
    wx.navigateTo({ url: '/pages/me/notify-settings/index' });
  },
});

