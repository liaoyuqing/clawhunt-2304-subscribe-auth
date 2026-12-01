#!/usr/bin/env node
/**
 * AC5「真机录屏」前置条件检测（纯 Node，无第三方依赖）。
 *
 * 用法：node tools/check-ac5-prereq.mjs
 * 输出：逐行表格，字段固定为 前置条件|期望|实测|结论（结论只允许 ok / missing）
 * 退出码：全部 ok = 0，否则 = 1
 */
import { existsSync, openSync, closeSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WIN = process.platform === 'win32';
const EXE_SUFFIXES = IS_WIN ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean) : [''];

// 本机实测记录的测试号 AppID（开发者工具登录态，未配置订阅消息模板）
const KNOWN_TEST_APPIDS = ['wxe31bc806057b0c24'];

const DEVTOOLS_DIRS = [
  'E:/微信web开发者工具',
  'C:/Program Files (x86)/Tencent/微信web开发者工具',
  'C:/Program Files/Tencent/微信web开发者工具',
  path.join(process.env.LOCALAPPDATA || '', 'Programs', '微信web开发者工具'),
  path.join(process.env.LOCALAPPDATA || '', '微信web开发者工具'),
];

const ADB_EXTRA_DIRS = [
  path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk', 'platform-tools'),
  path.join(process.env.ANDROID_HOME || '', 'platform-tools'),
  path.join(process.env.ANDROID_SDK_ROOT || '', 'platform-tools'),
  'C:/Android/platform-tools',
  'C:/platform-tools',
  'C:/adb',
];

const SCRCPY_EXTRA_DIRS = [
  path.join(process.env.LOCALAPPDATA || '', 'scrcpy'),
  'C:/scrcpy',
  path.join(process.env.USERPROFILE || '', 'scrcpy'),
  'C:/tools/scrcpy',
];

function pathEntries() {
  const raw = process.env.PATH || '';
  return raw.split(IS_WIN ? ';' : ':').map((s) => s.trim()).filter(Boolean);
}

/** 在 PATH 与额外目录里查找可执行文件，返回去重后的绝对路径列表。 */
function findExecutables(names, extraDirs) {
  const dirs = [...pathEntries(), ...extraDirs.filter(Boolean)];
  const found = [];
  const seen = new Set();
  for (const dir of dirs) {
    for (const name of names) {
      const suffixes = /\.[a-z0-9]+$/i.test(name) ? [''] : EXE_SUFFIXES;
      for (const suffix of suffixes) {
        const candidate = path.join(dir, name + suffix);
        const key = candidate.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        if (existsSync(candidate)) found.push(candidate);
      }
    }
  }
  return found;
}

function runToFile(file, args) {
  const tmp = path.join(tmpdir(), `ac5-prereq-${process.pid}-${Date.now()}.txt`);
  const fd = openSync(tmp, 'w');
  try {
    execFileSync(file, args, { stdio: ['ignore', fd, fd], timeout: 15000, windowsHide: true });
  } catch {
    // 让调用方按“命令失败/无输出”处理，下面统一读文件内容
  } finally {
    closeSync(fd);
  }
  let text = '';
  try {
    text = readFileSync(tmp, 'utf8');
  } finally {
    try { rmSync(tmp, { force: true }); } catch { /* 忽略清理失败 */ }
  }
  return text;
}

function countAdbDevices(adbPath) {
  const out = runToFile(adbPath, ['devices']);
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // 第一行是 “List of devices attached”，其后的 “<serial>\t<state>” 才是设备
  const devices = lines.filter((l) => !/^List of devices/i.test(l) && /\s/.test(l)).map((l) => l.split(/\s+/));
  return { lines, devices };
}

function readAppId() {
  const configPath = path.join(ROOT, 'project.config.json');
  if (!existsSync(configPath)) return { appId: '', configPath };
  try {
    const config = JSON.parse(readFileSync(configPath, 'utf8'));
    return { appId: String(config.appid || ''), configPath };
  } catch {
    return { appId: '', configPath };
  }
}

function templateEvidence() {
  const logPath = path.join(ROOT, 'docs', 'checks', 'console-real-api.log');
  if (!existsSync(logPath)) {
    return { logPath, unavailable: false, text: '' };
  }
  const text = readFileSync(logPath, 'utf8');
  return { logPath, unavailable: text.includes('No template data return'), text };
}

function displayWidth(text) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const wide =
      code >= 0x1100 &&
      (code <= 0x115f ||
        code === 0x2329 ||
        code === 0x232a ||
        (code >= 0x2e80 && code <= 0xa4cf) ||
        (code >= 0xac00 && code <= 0xd7a3) ||
        (code >= 0xf900 && code <= 0xfaff) ||
        (code >= 0xfe30 && code <= 0xfe6f) ||
        (code >= 0xff00 && code <= 0xff60) ||
        (code >= 0xffe0 && code <= 0xffe6));
    width += wide ? 2 : 1;
  }
  return width;
}

function pad(text, width) {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)));
}

const rows = [];

// 1. adb 可执行文件
const adbHits = findExecutables(['adb'], ADB_EXTRA_DIRS);
const adbPath = adbHits[0] || '';
rows.push({
  name: 'adb 可执行文件',
  expect: '存在于 PATH 或常见 Android SDK 目录',
  actual: adbPath ? `存在：${adbPath}` : `未找到（已查 PATH 与 ${ADB_EXTRA_DIRS.filter(Boolean).length} 个常见安装目录）`,
  ok: Boolean(adbPath),
});

// 2. adb devices 设备数
let deviceText = '';
if (adbPath) {
  const { devices } = countAdbDevices(adbPath);
  const ready = devices.filter((parts) => parts[1] === 'device');
  deviceText = `adb devices 枚举到 ${ready.length} 台已授权设备`;
  rows.push({
    name: 'adb devices 设备数',
    expect: '至少 1 台已授权安卓设备（state=device）',
    actual: deviceText + (ready.length ? `：${ready.map((p) => p[0]).join(', ')}` : ''),
    ok: ready.length > 0,
  });
} else {
  rows.push({
    name: 'adb devices 设备数',
    expect: '至少 1 台已授权安卓设备（state=device）',
    actual: 'adb 不可用，无法枚举设备：0 台',
    ok: false,
  });
}

// 3. scrcpy 可执行文件
const scrcpyHits = findExecutables(['scrcpy'], SCRCPY_EXTRA_DIRS);
const scrcpyPath = scrcpyHits[0] || '';
rows.push({
  name: 'scrcpy 可执行文件',
  expect: '存在于 PATH 或常见解压目录（可选工具，缺省时可用系统自带录屏）',
  actual: scrcpyPath ? `存在：${scrcpyPath}` : `未找到（已查 PATH 与 ${SCRCPY_EXTRA_DIRS.filter(Boolean).length} 个常见目录）`,
  ok: Boolean(scrcpyPath),
});

// 4. 微信开发者工具
const devtoolsDir = DEVTOOLS_DIRS.filter(Boolean).find((dir) => existsSync(dir)) || '';
const devtoolsClis = devtoolsDir
  ? ['cli.bat', 'cli', 'wechatide.cmd', 'wechatide.ps1'].map((n) => path.join(devtoolsDir, n)).filter((p) => existsSync(p))
  : [];
rows.push({
  name: '微信开发者工具',
  expect: '安装目录与官方 CLI 均存在（用于导入工程与真机调试）',
  actual: devtoolsDir
    ? `存在：${devtoolsDir}；CLI：${devtoolsClis.map((p) => path.basename(p)).join(', ') || '未找到'}`
    : `未找到（已查 ${DEVTOOLS_DIRS.filter(Boolean).length} 个常见安装目录）`,
  ok: Boolean(devtoolsDir) && devtoolsClis.length > 0,
});

// 5. 项目 appid 是否为测试号
const { appId, configPath } = readAppId();
const isTestAppId = !appId || KNOWN_TEST_APPIDS.includes(appId);
rows.push({
  name: '项目 appid',
  expect: '已配置订阅消息模板的正式 AppID（非测试号）',
  actual: appId
    ? `${appId}${isTestAppId ? '（测试号，未配置订阅消息模板）' : '（非测试号）'}；来源 project.config.json`
    : `未读取到 appid（${configPath}）`,
  ok: !isTestAppId,
});

// 6. 订阅消息模板可用性证据
const evidence = templateEvidence();
rows.push({
  name: '订阅消息模板可用性证据',
  expect: 'docs/checks/console-real-api.log 中不出现模板缺失报错',
  actual: evidence.unavailable
    ? 'console-real-api.log 记录 requestSubscribeMessage:fail No template data return, verify the template id exist'
    : existsSync(evidence.logPath)
      ? 'console-real-api.log 未出现模板缺失报错'
      : 'console-real-api.log 缺失，无任何模板可用性证据',
  ok: !evidence.unavailable && existsSync(evidence.logPath),
});

const headers = ['前置条件', '期望', '实测', '结论'];
const widths = [
  Math.max(...rows.map((r) => displayWidth(r.name)), displayWidth(headers[0])),
  Math.max(...rows.map((r) => displayWidth(r.expect)), displayWidth(headers[1])),
  Math.max(...rows.map((r) => displayWidth(r.actual)), displayWidth(headers[2])),
  Math.max(...rows.map((r) => displayWidth(r.ok ? 'ok' : 'missing')), displayWidth(headers[3])),
];
const line = (cells) => cells.map((c, i) => pad(c, widths[i])).join('|').replace(/\s+$/, '');
const print = (text) => console.log(text.replace(/\s+$/, ''));

print(line(headers));
for (const row of rows) {
  print(line([row.name, row.expect, row.actual, row.ok ? 'ok' : 'missing']));
}

const missing = rows.filter((r) => !r.ok);
print('');
print(`汇总：${rows.length} 项前置条件，ok ${rows.length - missing.length} 项，missing ${missing.length} 项`);
print(`缺失项：${missing.map((r) => r.name).join('；') || '无'}`);
if (missing.length === 0) {
  print('结论：AC5 真机录屏前置条件全部具备，可执行 docs/ac5-real-device-recording-guide.md 的补录清单');
} else {
  print('结论：AC5 真机录屏前置条件不满足，本机无法产出真机录屏（补录清单见 docs/ac5-real-device-recording-guide.md）');
}

process.exitCode = missing.length === 0 ? 0 : 1;
