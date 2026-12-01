# AC5 真机录屏补录清单

本文档服务于订单 2304 的 AC5「真机录屏：提交报名后弹出订阅授权框」。仓库当前**没有**真机录屏，本机实测结果见 `docs/checks/ac5-prereq.log`（6 项前置条件，5 项 missing）。本文档只描述补齐路径，本身不是证据：在真机录屏落地之前，`docs/checks/ac-states.log` 的 AC5 行保持「前置条件缺失 · 已如实标注」。

## 1. 设备与账号前置条件（缺一不可）

| 项 | 要求 | 如何确认 |
| --- | --- | --- |
| 安卓真机 | Android 8.0 及以上，已开启「开发者选项」与「USB 调试」 | `adb devices` 的 `List of devices attached` 下方出现 `<序列号>\tdevice` |
| 微信客户端 | 8.0.x 及以上，登录的微信号是该 AppID 的管理员、开发者或体验成员 | 手机微信「发现 → 小程序」能打开本项目预览码 |
| AppID 与模板 | 该 AppID 已在小程序后台「订阅消息 → 我的模板」里选好模板，至少含「报名结果」与「候补结果」（闭门会场景另需「审核结果」），并记下**真实模板 id** | 后台模板列表能看到模板 id 与模板名，不再是本仓库的 `TMPL_*` 本地代号 |
| 开发者工具登录态 | 微信开发者工具已登录同一账号，能对该 AppID 点「预览」或「真机调试」 | 工具右上角无「登录已过期」提示，点「预览」能出二维码 |
| 录屏工具 | 手机系统自带屏幕录制、`scrcpy`、或 `adb shell screenrecord` 任一 | 三者任一可用即可，不要求同时具备 |

本机实测缺的是前两项中的真机（adb 未安装、0 台设备）与第三项的模板配置（测试号 `wxe31bc806057b0c24` 未配置任何模板），原始输出见 `docs/checks/ac5-prereq.log`。

## 2. 工程侧一次性准备（只改配置，不改业务逻辑）

1. **替换模板 id**：打开 `miniprogram/config/subscribe-triggers.ts`，把 `TEMPLATE_CATALOG` 里 9 条 `templateId` 换成后台签发的真实 id，至少 `signup_result` 与 `waitlist_result` 必须换（闭门会还需 `review_result`）。`assertTriggerRules()` 在模块加载时校验「每个组合不超过 3 个模板、无重复、无未知模板、目录无孤儿模板」，配置写错会直接抛错，不会静默截断。
2. **确认演示适配器不启用**：真机录制必须打开 `pages/signup/index`（**不带** `demoAuth=1`）。页面顶部若出现「演示模式：授权面板为演示适配器（模拟器取证用，非微信官方弹窗）」横幅，说明还走在演示路径上，录出来的内容无效。
3. **让上报体在录屏里可见**：`miniprogram/mock/subscriptions.ts` 的 `reportGrants` 每次上报都会打印一行
   `[subscriptions] POST /api/mini/subscriptions/grants {"trigger":...,"results":{...},"ts":...}`。
   推荐用开发者工具的「真机调试」窗口录制 PC 画面：窗口里同时有手机实况画面与 Console 面板，官方授权框与上报体在同一段录屏里；若用手机自带录屏，则需要把 Console 画面与手机屏幕同框（例如手机录屏 + PC 控制台并排录制）。
4. 确认 `miniprogram/services/subscriptions.ts` 仍指向 mock（本单按题意用接口桩），这样上报体只出现在 console，不需要后端配合。

## 3. 录制步骤（允许、取消各录一条，每条 60–120 秒）

### 3.1 允许一次 —— `record/real-device-accept.mp4`

1. 开发者工具点「真机调试」（或「预览」），手机微信扫码打开 `pages/signup/index`。
2. 开始录屏。
3. 在报名页停留 2 秒，让「本次将申请：报名结果 + 候补结果」与「一次性订阅：每授权一次可接收一条通知」两处文案进入画面。
4. 点击「提交报名」按钮。
5. **微信官方订阅授权框弹出**（微信原生面板，标题「订阅消息」，逐条列出模板名，底部「允许」「取消」）。停留 2 秒，画面必须能辨认这是微信官方弹窗，而不是页面内自绘的 `.demo-dialog`。
6. 点「允许」。
7. 页面出现结果区：「报名已提交」「报名编号：SIGN-2304-0001」「订阅模板：signup_result + waitlist_result」「授权结果：已允许本次订阅」。
8. 切到 Console，让这一行完整入镜：`[subscriptions] POST /api/mini/subscriptions/grants {"trigger":"signup_submit","results":{"<报名结果模板id>":"accept","<候补结果模板id>":"accept"},"ts":<13 位毫秒>}`。
9. 停止录屏。

### 3.2 取消一次 —— `record/real-device-cancel.mp4`

步骤同上，第 6 步点「取消」。预期：

- 页面显示「授权结果：已取消授权弹窗」；
- Console 里仍有上报行，`results` 是空对象 `{}`，`trigger` 与 `ts` 照常存在——这条同时证明 AC3「取消授权仍上报」在真机路径下成立。

## 4. 文件命名与放置位置

| 文件 | 内容 |
| --- | --- |
| `record/real-device-accept.mp4` | 提交报名 → 官方授权框 → 允许 → 上报体 results 为 accept |
| `record/real-device-cancel.mp4` | 提交报名 → 官方授权框 → 取消 → 上报体 results 为 {} |
| `shots/real-device-auth-dialog.png`（可选） | 官方授权框那一帧的截图，便于 README 内联引用 |

命名固定小写，场景后缀只用 `accept` / `cancel`。**不要覆盖** `record/simulator-subscribe-flow.mp4`（它是模拟器录屏，保留作为「非真机」的对照证据，不得改名为真机录屏）。

## 5. README 需要补的三项

在 README 第 7 节 AC5 行的证据列换成新的真机录屏路径，并在第 11 节「AC5 前置条件与补录说明」里补：

1. **设备型号**（例：`Xiaomi 14`、`Pixel 7`，写手机厂商与型号，不写序列号）；
2. **系统版本**（例：`Android 14 / HyperOS 1.0.6`，写系统版本号）；
3. **复现步骤**（真机调试二维码 → 打开 `pages/signup/index` → 点「提交报名」→ 在官方弹窗点「允许」/「取消」→ 在 Console 看 `[subscriptions] POST /api/mini/subscriptions/grants` 那一行）。

另加一句录制日期与录屏时长。

## 6. 录完如何复验（四项全过才算补齐）

1. **弹窗来源**：录屏里是微信官方订阅授权框，页面无「演示模式」横幅；`tests/trigger-combo.spec.ts` 对 `requestSubscribeMessage` 在报名请求之前被同步调用的时序断言仍然通过（真机路径与单测走同一个 `beginSignupSubmit`）。
2. **允许场景的上报体**：Console 行的 `trigger` 是 `signup_submit`，`results` 两个模板均为 `accept`，`ts` 为 13 位毫秒数（对应 `tests/report-body.spec.ts` 对 `{trigger, results, ts}` 逐模板取回调值的断言）。
3. **取消场景的上报体**：`results` 为 `{}` 且上报仍发出（对应同文件「取消授权仍上报」用例）。
4. **文档三项齐全**：README 有设备型号、系统版本、复现步骤，文件名与路径符合第 4 节。

复验命令（在仓库根目录）：

```bash
npm run verify                          # build:npm + typecheck + test，6 文件 29 例，不得减少
node tools/check-ac5-prereq.mjs         # 有真机并配好模板后，6 项应全部 ok、退出码 0
```

`check-ac5-prereq.mjs` 变绿后，把它的原始输出（含末行 `[exit code: 0]`）覆盖写入 `docs/checks/ac5-prereq.log`，作为「前置条件已具备」的新证据。

## 7. 补齐后需要同步改的文件

- `docs/checks/ac-states.log`：AC5 各行「实测值」改为本机真机实测（设备型号、系统版本、允许/取消两条录屏路径），「证据文件」列指向新的 mp4 与截图；原「前置条件缺失 · 已如实标注」的表述删除。
- `README.md`：第 7 节 AC5 行的证据换成真机录屏；第 9 节「已知缺口」第 1、2 条改为已补齐或删除；第 11 节补设备型号、系统版本、复现步骤。
- `record/` 两个新 mp4、`shots/` 官方弹窗截图。
- 重新入队推送：

```bash
node "E:/AI接单/.dsh/skills/clawhunt-bidding/scripts/repo-queue.mjs" enqueue --identity AsterCode --pid 2304 --repo clawhunt-2304-subscribe-auth --source "<仓库绝对路径>" --wait
```

队列返回 done 后，用 `https://api.github.com/repos/liaoyuqing/clawhunt-2304-subscribe-auth/git/ref/heads/main` 核 40 位 sha，再用 `https://codeload.github.com/liaoyuqing/clawhunt-2304-subscribe-auth/zip/refs/heads/main` 下载解压确认新 mp4 确实落地（本机到 github.com:443 不通，不要反复重试 `git push`）。

## 8. 如果确实拿不到真机或模板

按买方在退回说明里的书面授权：在重交说明中写清缺的是哪一项前置条件（无安卓真机 / 测试号未配置订阅消息模板），由平台转交处理。**不得**用模拟器录屏、自绘演示面板或任何剪辑手段冒充真机录屏，也不得把 `record/simulator-subscribe-flow.mp4` 改名为真机录屏——这条红线在 `docs/checks/ac-states.log` 的「真机能力 ｜ 不得虚构」状态项里已固定。
