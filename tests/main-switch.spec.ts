import { describe, expect, it } from 'vitest';
import { GET_SETTING_OPTIONS } from '../miniprogram/utils/subscribe';
import { parseMasterSwitch } from '../miniprogram/utils/settings';

describe('AC4 wx.getSetting subscriptions main switch', () => {
  it('requests withSubscriptions', () => {
    expect(GET_SETTING_OPTIONS).toEqual({ withSubscriptions: true });
  });

  it('reads an enabled main switch', () => {
    expect(parseMasterSwitch({ subscriptionsSetting: { mainSwitch: true } })).toBe(true);
  });

  it('reads a disabled main switch', () => {
    expect(parseMasterSwitch({ subscriptionsSetting: { mainSwitch: false } })).toBe(false);
  });

  it('defaults to enabled when the setting is unavailable', () => {
    expect(parseMasterSwitch(undefined)).toBe(true);
    expect(parseMasterSwitch({})).toBe(true);
  });

  it('ignores item settings for the main switch', () => {
    expect(parseMasterSwitch({
      subscriptionsSetting: {
        mainSwitch: false,
        itemSettings: { TMPL_SIGNUP_RESULT: 'reject' },
      },
    })).toBe(false);
  });
});

