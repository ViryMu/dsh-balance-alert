# 余额预警 · dsh-balance-alert

在输入框上方常驻显示 DeepSeek 账号的**余额**与**赠金**，对话结束后自动刷新；余额吃紧时，用两张插画把你叫住。

<p align="center">
  <img src="assets/jar-warn.webp" width="300" alt="米缸预警">
  <img src="assets/bowl-warn.webp" width="260" alt="空碗预警">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-balance-alert"><img alt="npm version" src="https://img.shields.io/npm/v/dsh-balance-alert?color=2563eb"></a>
  <a href="https://www.npmjs.com/package/dsh-balance-alert"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-balance-alert"></a>
  <img alt="license" src="https://img.shields.io/npm/l/dsh-balance-alert">
  <img alt="DSH" src="https://img.shields.io/badge/DSH-0.2.2--rc.5-7c3aed">
  <a href="https://awesome-dsh-plugin.com/p/ViryMu/dsh-balance-alert/"><img alt="marketplace" src="https://img.shields.io/badge/%E6%8F%92%E4%BB%B6%E5%B8%82%E5%9C%BA-%E4%BD%99%E9%A2%9D%E9%A2%84%E8%AD%A6-b45309"></a>
</p>

---

## 为什么需要它

DeepSeek 的余额只在「设置 → 账号」里能看到。等你想起去看的时候，往往已经在一轮对话中途被掐断了。

这个插件把余额挂在输入框上方，**每轮对话结束就刷新**，并在两条警戒线上主动提醒：

| 档位 | 触发 | 表现 |
|---|---|---|
| 🟡 米缸 | 可用合计 < **¥2.00** | 大肥鱼趴在米缸沿上，缸底只剩一小撮米 |
| 🔴 空碗 | 可用合计 < **¥0.10** | 大肥鱼哭着端一只空碗，一滴米都没了 |

---

## 功能

- **双模块胶囊**：`余额`（充值钱包）与 `赠金`（赠送钱包）分开显示，等宽数字不抖动。
- **六个刷新时机**：打开页面、每 60 秒轮询、对话开始、对话结束（约 1 秒，另在 6 秒后补读一次以等待账单落库）、窗口重新获得焦点、点击胶囊。
- **悬停明细**：可用合计、充值、赠金、更新时间，以及「刷新」「充值」「设置」「预览」四个按钮。
- **自定义阈值**：点「设置」可以把两条警戒线改成自己的值（默认仍是 ¥2 / ¥0.10），保存后立即生效并记住。
- **两级预警**：只在**越线**时弹一次，20% 滞回防抖；一直低于红线时每 30 分钟最多再提醒一次；可勾选「本次不再提醒」。
- **绝不伪造数字**：未登录显示「未登录」，读取失败显示「读取失败」，并给出一行诊断原因；已经读到过真实数字后若某次失败，保留上一次的数值。
- **零第三方依赖**：不引入任何 npm 运行时依赖，插画以 base64 内嵌，安装后离线可用。
- **主题自适应**：只用 DSH 的主题 token，深浅色自动跟随；尊重 `prefers-reduced-motion`。

## 安装

**方式一 · 插件市场（推荐）**

在 DSH 侧边栏打开 **插件市场**（或 **插件 → 发现**），搜索「余额预警」→ 安装。已收录进 [awesome-dsh-plugin 目录](https://awesome-dsh-plugin.com/p/ViryMu/dsh-balance-alert/)，目录每天重建一次，刚发布的新版本可能晚几小时出现。

**方式二 · 添加插件**

**插件** → **添加插件** → 包名填 `dsh-balance-alert` → 安装，装完点「立即启用」。

**方式三 · 命令行**

```sh
dsh plugin add dsh-balance-alert
```

装好后刷新页面（客户端模块需要重新加载）。如果胶囊没有出现，重启一次 DSH。

## 使用

胶囊出现在输入框卡片正上方、右对齐。点一下就是刷新，悬停展开明细。

| 按钮 | 作用 |
|---|---|
| 刷新 | 马上重读一次余额 |
| 充值 | 打开 DeepSeek 平台充值页 |
| 设置 | 打开「余额预警设置」，改两条警戒线 |
| 预览 | 每点一次在「米缸」和「空碗」之间切换，提前看清预警长什么样 |

### 设置

点「设置」打开的窗口照 DSH 设置页的布局：左边一列是模块，右边是该模块的内容，内容多时右侧单独滚动。

目前只有一个模块「预警阈值」：

| 项 | 默认 | 说明 |
|---|---|---|
| 初级预警（米缸） | ¥2.00 | 余额低于它时提示「米缸快没米了」 |
| 严重预警（空碗） | ¥0.10 | 余额低于它时提示「一粒米都不剩了」 |

- 两项都必须是数字，且**严重预警要低于初级预警**，否则点保存会提示错误；
- 「恢复默认」清掉自定义值，回到插件配置里的 `warnCny` / `alertCny`；
- 保存后立刻生效，并存在本地，重开 DSH 仍然有效。

## 配置

在插件行的 `config` 里改：

| 字段 | 默认 | 说明 |
|---|---|---|
| `warnCny` | `2` | 米缸警戒线（元），必须大于 `alertCny` |
| `alertCny` | `0.1` | 空碗警戒线（元） |
| `pollIntervalSeconds` | `60` | 轮询间隔，最小 15 秒 |
| `criticalRemindMinutes` | `30` | 低于红线时重复提醒的间隔，`0` 表示只提醒一次 |
| `hideZeroBonus` | `false` | 赠金为 0 时是否隐藏该模块 |

```yaml
- insert:
    - id: balance-watch
      name: dsh-balance-alert
      config:
        warnCny: 2
        alertCny: 0.1
        pollIntervalSeconds: 60
        criticalRemindMinutes: 30
        hideZeroBonus: false
```

## 数据来源与隐私

余额来自 DSH 内置的 DeepSeek 账号服务：

```js
ctx.remote.account.getBalance(clientMetadata)
// → { status: 'ready', value: ['充值钱包'], bonusWallets: ['赠送钱包'] }
```

也就是说：

- **需要先在「设置 → 账号」里登录 DeepSeek 账号**。只用 API Key 调用模型的配置取不到账号余额。
- 插件**不读取、不保存任何凭证**，凭证始终留在 Host 进程。
- 插件不发起除该账号查询以外的任何网络请求；不采集、不上报任何数据。
- 余额只存在于浏览器内存，不落盘。

## 已知限制

- 胶囊属于会话作用域：**没有打开任何会话时不会显示**。
- 只有 CNY 钱包参与警戒判定；账户只有其它币种时只显示金额、不变色。
- 余额是**查询所得的快照**，平台账单有秒级延迟，对话刚结束的一两秒内可能仍是旧值。
- 在只读的远程共享页面上，账号接口可能被网关拒绝，此时停在「读取失败」。
- 浏览器不支持 WebP 时会退回内置矢量插画（样式不同，功能不受影响）。

## 常见问题

**胶囊显示「读取失败」？**
悬停看卡片底部的「诊断」一行：

| 诊断 | 含义 | 处理 |
|---|---|---|
| 平台返回失败 | 平台接口报错或凭证失效 | 到「设置 → 账号」重新登录 |
| 网络或超时 | 请求没发出去或超时 | 检查网络/代理，点「刷新」重试 |
| 接口调用被拒绝 | 网关拒绝了这次调用 | 确认当前页面是本人使用，而非远程只读共享 |
| 没有可读的钱包 | 返回了数据但没有 CNY/USD 钱包 | 到账号页确认钱包状态 |

**显示「未登录」？**
「设置 → 账号」里没有登录 DeepSeek 账号，或凭证已过期。

**数字更新很慢？**
正常情况下对话结束后约 1 秒刷新。若明显滞后，可能是 Host 端会话状态没有推送，此时最快的办法是切一下窗口（重新获得焦点会立刻刷新）或点一下胶囊。

**不会弹窗？**
只有在**从安全区跨过警戒线**那一刻才弹。已经低于警戒线时不会反复弹；想确认效果用「预览」。

## 更新日志

### 1.1.0 · 2026-11-28

- **新增「设置」**：可以把两条警戒线改成自己的值（默认仍是 ¥2 / ¥0.10）。窗口照 DSH 设置页的布局：左侧模块列表，右侧内容区（内容多时单独滚动）。保存后立即生效，并存在本地。
- **按钮文案精简**：立即刷新 → 刷新、去充值 → 充值、预览预警 → 预览；新增「设置」，顺序为 `刷新 │ 充值 │ 设置 │ 预览`。
- 阈值改动会立刻重算胶囊颜色与预警判定；「恢复默认」回到插件配置里的值。
- 发版脚本改用 npm 源的索引条目与附注标签（`v1.1.0` 现在会被 `--follow-tags` 推送）。

### 1.0.0 · 2026-11-22

- 首个版本：余额/赠金双模块胶囊、六种刷新时机、两级越线预警（米缸 / 空碗）、两张插画、预览与充值入口。

## 兼容性

- 在 **DSH 0.2.2-rc.5**（Desktop / Windows）上开发与验证。
- 依赖 DSH 内置的 `deepseek-account` 账号服务与 `ui-session` 会话状态服务，二者属于标准组合。
- 无 Node 版本要求，无原生模块，无安装脚本。

## 开发

```
index.js             Host 半：校验配置并注入页面
client.js            客户端半：轮询、判定、胶囊、预警弹窗（含内嵌插画）
assets/              运行用的插画（透明 WebP，会被注入 client.js）
art-source/          插画原图，仅仓库保留，不进 npm 包
market/index.json    插件市场索引（「发现」用），指向 npm 上的版本
scripts/             发版与插画注入脚本
locale/              插件卡片与详情页的标题/描述
docs/DETAIL.md       插件详情页文档
test/                decide() 等纯逻辑单测
```

```sh
node --test test/decide.test.mjs      # 纯逻辑测试
```

**换插画**：替换 `assets/jar-warn.webp` 或 `assets/bowl-warn.webp`，然后

```sh
node scripts/inject-art.mjs           # 把 base64 写回 client.js
```

**发版**（顺序不能颠倒）：

```sh
node scripts/release.mjs 1.2.0        # 加 --dry-run 只看计划
npm publish                           # 真正发到 npm（需要 2FA）
npm view dsh-balance-alert@1.2.0 version   # 确认已上线
git push --follow-tags
```

脚本会做三件事：把版本号写进 `package.json` 并提交、在 `market/index.json` 里新增一条指向 **npm 上的同名版本**、打一个**附注标签**（`git tag -a`，`--follow-tags` 才推得上去）。

为什么先发布再推送：索引写的是「1.2.0 在 npm 上」。先推索引、后发布的话，中间那几分钟里别人点安装会装不上。

> 市场条目本身（`data/plugins/<owner>__<repo>.yml`）**不需要**每次发版都改：目录每天重建时会重新读 npm 版本号。

## 许可证

MIT
