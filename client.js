/**
 * Browser half of balance-watch: a read-only balance chip above the composer.
 *
 * Everything the chip needs is derived from one store; the Host half only
 * supplies the validated config through a page global. Reads go through the
 * shipped DeepSeek account service, so this module never sees a credential and
 * never fabricates a number: a failed read keeps the last known value, and an
 * unknown account renders "not signed in" instead of zero.
 */
window.__ModuleLoader__.load({
  id: 'dsh-balance-alert',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'balanceWatch'
    const CONFIG_GLOBAL = '__DSH_BALANCE_WATCH_CONFIG__'
    const FALLBACK_CONFIG = {
      warnCny: 2,
      alertCny: 0.1,
      pollIntervalSeconds: 60,
      criticalRemindMinutes: 30,
      hideZeroBonus: false,
    }
    const EN = {
      balance: 'Balance',
      bonus: 'Bonus',
      available: 'Available',
      loading: '—',
      signedOut: 'Not signed in',
      failed: 'Read failed',
      updated: 'Updated',
      refresh: 'Refresh',
      topUp: 'Top up',
      preview: 'Preview',
      settings: 'Settings',
      settingsTitle: 'Balance alert settings',
      settingsSubtitle: 'Leave these untouched to keep the thresholds shipped with the plugin.',
      settingsModules: 'Alert thresholds',
      warnLabel: 'First warning (rice jar)',
      warnHint: 'Shows "the rice jar is almost empty" once the balance drops below this.',
      alertLabel: 'Critical warning (empty bowl)',
      alertHint: 'Shows "not a single grain left" once the balance drops below this.',
      unit: 'CNY',
      defaultTag: 'default',
      restoreDefault: 'Restore defaults',
      save: 'Save',
      cancel: 'Cancel',
      saved: 'Saved, applies immediately.',
      errNumber: 'Enter a valid number.',
      errOrder: 'The critical line must stay below the first warning.',
      aria: 'DeepSeek account balance',
      warnTitle: 'The rice jar is running low',
      warnLine: 'Master, the rice jar is almost empty…',
      critTitle: 'Not a single grain left',
      critLine: 'I scraped the bottom of the bowl. There is nothing left…',
      ok: 'Got it',
      snooze: "Don't remind me again this session",
      close: 'Close',
      reason: 'Diagnostic',
      reasonPlatform: 'Platform returned a failure',
      reasonNetwork: 'Network error or timeout',
      reasonRejected: 'The call was rejected',
      reasonNoWallet: 'No readable wallet',
    }
    const ZH = {
      balance: '余额',
      bonus: '赠金',
      available: '可用合计',
      loading: '—',
      signedOut: '未登录',
      failed: '读取失败',
      updated: '更新于',
      refresh: '刷新',
      topUp: '充值',
      preview: '预览',
      settings: '设置',
      settingsTitle: '余额预警设置',
      settingsSubtitle: '不设置时使用插件自带的默认阈值，改动立即生效。',
      settingsModules: '预警阈值',
      warnLabel: '初级预警（米缸）',
      warnHint: '余额低于这个值时提示「米缸快没米了」。',
      alertLabel: '严重预警（空碗）',
      alertHint: '余额低于这个值时提示「一粒米都不剩了」。',
      unit: '元',
      defaultTag: '默认',
      restoreDefault: '恢复默认',
      save: '保存',
      cancel: '取消',
      saved: '已保存，立即生效',
      errNumber: '请填写有效的数字',
      errOrder: '严重预警必须低于初级预警',
      aria: 'DeepSeek 账号余额',
      warnTitle: '米缸快见底了',
      warnLine: '主人，米缸快没米了…',
      critTitle: '一粒米都不剩了',
      critLine: '呜…碗底都刮干净了，我真的没饭吃了',
      ok: '我知道了',
      snooze: '本次不再提醒',
      close: '关闭',
      reason: '诊断',
      reasonPlatform: '平台返回失败',
      reasonNetwork: '网络或超时',
      reasonRejected: '接口调用被拒绝',
      reasonNoWallet: '没有可读的钱包',
    }

    /* ------------------------------------------------------------------ */
    /* pure helpers                                                        */
    /* ------------------------------------------------------------------ */

    function numberOr(value, fallback) {
      const parsed = Number(value)
      return Number.isFinite(parsed) ? parsed : fallback
    }

    /** Read the Host-published config, clamped again for safety. */
    function readConfig() {
      let raw
      try {
        raw = globalThis[CONFIG_GLOBAL]
      } catch {
        raw = undefined
      }
      const input = raw !== null && typeof raw === 'object' ? raw : {}
      return {
        warnCny: Math.max(0, numberOr(input.warnCny, FALLBACK_CONFIG.warnCny)),
        alertCny: Math.max(0, numberOr(input.alertCny, FALLBACK_CONFIG.alertCny)),
        pollIntervalSeconds: Math.max(15, Math.round(numberOr(input.pollIntervalSeconds, FALLBACK_CONFIG.pollIntervalSeconds))),
        criticalRemindMinutes: Math.max(0, Math.round(numberOr(input.criticalRemindMinutes, FALLBACK_CONFIG.criticalRemindMinutes))),
        hideZeroBonus: input.hideZeroBonus === true,
      }
    }

    /* ------------------------------------------------------------------ */
    /* user-overridable thresholds                                         */
    /* ------------------------------------------------------------------ */

    /** Where a user's own thresholds live. Absent means "use the shipped config". */
    const THRESHOLDS_KEY = 'dsh-balance-watch:thresholds'

    /**
     * Merge a user override over the shipped config.
     * @param config - validated Host config.
     * @param override - `{ warnCny, alertCny }` or null.
     * @returns a config whose two thresholds may come from the override.
     */
    function mergeThresholds(config, override) {
      if (override === null || override === undefined) return config
      return { ...config, warnCny: override.warnCny, alertCny: override.alertCny }
    }

    /**
     * Validate two operator-entered thresholds.
     *
     * Rules: both finite and non-negative, and the critical line strictly below
     * the warning line — otherwise one tier shadows the other. A zero critical
     * line simply means "only the first warning ever fires".
     *
     * @param input - `{ warnCny, alertCny }` as typed.
     * @returns `{ ok: true, value }` or `{ ok: false, error }`, error being
     *   `number` or `order` so the caller can pick the message.
     */
    function sanitizeThresholds(input) {
      const warnCny = Number(input === null || input === undefined ? NaN : input.warnCny)
      const alertCny = Number(input === null || input === undefined ? NaN : input.alertCny)
      if (!Number.isFinite(warnCny) || !Number.isFinite(alertCny)) return { ok: false, error: 'number' }
      if (warnCny < 0 || alertCny < 0 || warnCny > 1e7 || alertCny > 1e7) return { ok: false, error: 'number' }
      if (alertCny >= warnCny) return { ok: false, error: 'order' }
      return { ok: true, value: { warnCny, alertCny } }
    }

    /** The stored override, or null when absent, unreadable, or invalid. */
    function readStoredThresholds() {
      try {
        const raw = localStorage.getItem(THRESHOLDS_KEY)
        if (raw === null) return null
        const result = sanitizeThresholds(JSON.parse(raw))
        return result.ok ? result.value : null
      } catch {
        return null
      }
    }

    function writeStoredThresholds(value) {
      try {
        localStorage.setItem(THRESHOLDS_KEY, JSON.stringify(value))
      } catch {
        /* storage may be unavailable; the in-memory store still applies */
      }
    }

    function clearStoredThresholds() {
      try {
        localStorage.removeItem(THRESHOLDS_KEY)
      } catch {
        /* ignore */
      }
    }

    /** Two decimals, truncated (the account surface rounds down, never up). */
    function trunc2(value) {
      const text = value.toFixed(4)
      const dot = text.indexOf('.')
      return dot === -1 ? text : text.slice(0, dot + 3)
    }

    function groupDigits(text) {
      const dot = text.indexOf('.')
      const whole = dot === -1 ? text : text.slice(0, dot)
      const rest = dot === -1 ? '' : text.slice(dot)
      return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + rest
    }

    function symbolOf(currency) {
      if (currency === 'CNY') return '¥'
      if (currency === 'USD') return '$'
      return typeof currency === 'string' && currency !== '' ? currency + ' ' : ''
    }

    /** Same display rules as the account page: 0, sub-cent, then two decimals. */
    function formatMoney(value, currency) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null
      const symbol = symbolOf(currency)
      if (value === 0) return symbol + '0.00'
      if (value < 0) {
        const abs = Math.abs(value)
        return '-' + symbol + (abs < 0.01 ? '0.01' : groupDigits(trunc2(abs)))
      }
      if (value < 0.01) return '<' + symbol + '0.01'
      return symbol + groupDigits(trunc2(value))
    }

    /** First CNY wallet, else the first decodable wallet of any currency. */
    function pickWallet(list) {
      if (!Array.isArray(list)) return null
      const valid = []
      for (const wallet of list) {
        if (!wallet || typeof wallet.balance !== 'string') continue
        const value = Number(wallet.balance)
        if (!Number.isFinite(value)) continue
        valid.push({ currency: typeof wallet.currency === 'string' ? wallet.currency : 'CNY', value })
      }
      if (valid.length === 0) return null
      for (const wallet of valid) if (wallet.currency === 'CNY') return wallet
      return valid[0]
    }

    function tierOf(total, currency, config) {
      if (currency !== 'CNY' || !Number.isFinite(total)) return null
      if (total < config.alertCny) return 'critical'
      if (total < config.warnCny) return 'warn'
      return 'safe'
    }

    function blankState() {
      return { phase: 'loading', toppedUp: null, granted: null, total: null, currency: null, tier: null, updatedAt: 0, stale: false, reason: null }
    }

    /** Project one account-balance answer onto the chip's state. */
    function normalize(result, config) {
      const updatedAt = Date.now()
      if (result === null || result === undefined) return { ...blankState(), phase: 'signed-out', updatedAt }
      if (result.status !== 'ready') return { ...blankState(), phase: 'failed', updatedAt, reason: 'platform' }
      const toppedUp = pickWallet(result.value)
      const granted = pickWallet(result.bonusWallets)
      if (toppedUp === null && granted === null) return { ...blankState(), phase: 'failed', updatedAt, reason: 'no-wallet' }
      const total = (toppedUp === null ? 0 : toppedUp.value) + (granted === null ? 0 : granted.value)
      const currency = (toppedUp || granted).currency
      return {
        phase: 'ready',
        toppedUp,
        granted,
        total,
        currency,
        tier: tierOf(total, currency, config),
        updatedAt,
        stale: false,
        reason: null,
      }
    }

    function sameWallet(left, right) {
      if (left === right) return true
      if (left === null || right === null) return false
      return left.currency === right.currency && left.value === right.value
    }

    function sameState(left, right) {
      return left.phase === right.phase
        && left.tier === right.tier
        && left.total === right.total
        && left.updatedAt === right.updatedAt
        && left.stale === right.stale
        && left.reason === right.reason
        && sameWallet(left.toppedUp, right.toppedUp)
        && sameWallet(left.granted, right.granted)
    }

    /** Count the sessions currently running, from the shared status map. */
    function countRunning(statuses) {
      if (!statuses || typeof statuses.values !== 'function') return 0
      let running = 0
      for (const status of statuses.values()) if (status && status.running === true) running += 1
      return running
    }

    const SHARED_ALERT_KEY = 'dsh-balance-watch:last-alert'

    function readSharedAlert() {
      try {
        const raw = localStorage.getItem(SHARED_ALERT_KEY)
        if (raw === null) return null
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed.at !== 'number' || typeof parsed.tier !== 'string') return null
        return parsed
      } catch {
        return null
      }
    }

    function writeSharedAlert(tier, at) {
      try {
        localStorage.setItem(SHARED_ALERT_KEY, JSON.stringify({ tier, at }))
      } catch {
        /* storage may be unavailable; the in-page memory still holds */
      }
    }

    /**
     * Decide whether this reading should open a warning.
     *
     * Only a crossing opens a panel: entering the amber band shows the jar once,
     * entering the red band shows the empty bowl once. Remaining under a line
     * stays quiet until the balance climbs back over `warn × 1.2`, which re-arms
     * the memory; the red band alone may remind again after its cooldown.
     *
     * @param state - current chip state.
     * @param memory - mutable crossing memory (armed, shownTier, shownAt).
     * @param config - thresholds and cooldown.
     * @param now - millisecond clock.
     * @returns the tier to present, or null for no panel.
     */
    function evaluateAlert(state, memory, config, now) {
      if (state.phase !== 'ready' || state.tier === null) return null
      if (state.tier === 'safe') {
        if (typeof state.total === 'number' && state.total >= config.warnCny * 1.2) {
          memory.armed = true
          memory.shownTier = null
        }
        return null
      }
      if (!memory.armed) {
        if (state.tier !== 'critical') return null
        if (memory.shownTier !== 'critical') {
          memory.shownTier = 'critical'
          memory.shownAt = now
          return 'critical'
        }
        const gap = config.criticalRemindMinutes * 60000
        if (gap <= 0 || now - memory.shownAt < gap) return null
        memory.shownAt = now
        return 'critical'
      }
      memory.armed = false
      memory.shownTier = state.tier
      memory.shownAt = now
      return state.tier
    }

    /** Minimal external store: stable snapshot identity between writes. */
    function createStore(initial) {
      let snapshot = initial
      const listeners = new Set()
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          snapshot = next
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch (error) {
              console.error('[balance-watch] listener failed', error)
            }
          }
        },
      }
    }

    /* ------------------------------------------------------------------ */
    /* styles                                                              */
    /* ------------------------------------------------------------------ */

    const CSS = `
.bw-dock{box-sizing:border-box;flex:none;display:flex;justify-content:flex-end;
  width:calc(100% - var(--dsh-composer-side-clearance) - var(--dsh-composer-side-clearance) - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset));
  max-width:calc(var(--dsh-composer-card-max-width) - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset));
  margin:0 auto;padding:0 calc(var(--dsh-composer-dock-inset) + 2px);}
.bw-pill{position:relative;display:inline-flex;align-items:center;height:22px;padding:0 8px;
  border:0.5px solid var(--dsw-alias-border-l1);border-radius:999px;
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary-dimmed);
  font-family:Inter,var(--dsw-font-family);font-size:11px;line-height:1;
  cursor:pointer;user-select:none;outline:none;-webkit-user-select:none;}
.bw-pill:hover{background:var(--dsw-alias-interactive-bg-hover);}
.bw-pill:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));outline-offset:2px;}
.bw-dot{flex:none;width:5px;height:5px;margin-right:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary);}
.bw-pill[data-phase="loading"] .bw-dot{opacity:.5;}
.bw-pill[data-tier="safe"] .bw-dot{background:var(--dsw-alias-state-success-primary);}
.bw-pill[data-tier="warn"] .bw-dot{background:var(--dsw-alias-state-warn-primary);}
.bw-pill[data-tier="critical"] .bw-dot{background:var(--dsw-alias-state-error-primary);animation:bw-breathe 1.8s ease-in-out infinite;}
@keyframes bw-breathe{0%,100%{opacity:1}50%{opacity:.45}}
.bw-mod{display:inline-flex;align-items:baseline;gap:4px;}
.bw-mod + .bw-mod{margin-left:8px;padding-left:8px;border-left:0.5px solid var(--dsw-alias-border-l1);}
.bw-label{color:var(--dsw-alias-label-tertiary);font-size:10px;}
.bw-num{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:.01em;}
.bw-pill[data-tier="warn"] .bw-num{color:var(--dsw-alias-state-warn-label);}
.bw-pill[data-tier="critical"] .bw-num{color:var(--dsw-alias-state-error-primary);}
.bw-pill[data-phase="signed-out"] .bw-num,.bw-pill[data-phase="failed"] .bw-num,
.bw-pill[data-phase="loading"] .bw-num{color:var(--dsw-alias-label-tertiary);font-weight:500;}
.bw-tip{position:absolute;right:0;bottom:calc(100% + 6px);z-index:30;display:none;box-sizing:border-box;
  min-width:300px;padding:10px 10px 8px;border:0.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);
  box-shadow:var(--dsw-elevation-soft);color:var(--dsw-alias-label-primary);
  font-size:12px;line-height:18px;text-align:left;cursor:default;}
.bw-pill:hover .bw-tip,.bw-pill:focus-visible .bw-tip,.bw-pill:focus-within .bw-tip{display:block;}
.bw-row{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.bw-row + .bw-row{margin-top:4px;}
.bw-total{padding-bottom:6px;margin-bottom:6px;border-bottom:0.5px solid var(--dsw-alias-border-l1);font-weight:600;}
.bw-row-label{color:var(--dsw-alias-label-tertiary);}
.bw-row-value{font-variant-numeric:tabular-nums;}
.bw-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;
  color:var(--dsw-alias-label-tertiary);font-size:11px;}
.bw-reason{margin-top:6px;padding-top:6px;border-top:0.5px solid var(--dsw-alias-border-l1);
  font-size:11px;line-height:16px;color:var(--dsw-alias-state-warn-label);word-break:break-word;}
.bw-actions{display:flex;gap:6px;}
.bw-btn{height:22px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary-dimmed);
  font-family:inherit;font-size:11px;line-height:1;cursor:pointer;}
.bw-btn:hover{background:var(--dsw-alias-interactive-bg-hover);}
.bw-btn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));outline-offset:1px;}
@media (prefers-reduced-motion: reduce){.bw-pill[data-tier="critical"] .bw-dot{animation:none;}}
.bw-alert{position:absolute;inset:0;z-index:40;display:grid;place-items:center;box-sizing:border-box;
  padding:24px;background:rgba(12,16,34,.46);animation:bw-fade 150ms ease-out;}
.bw-panel{position:relative;box-sizing:border-box;width:min(420px,100%);max-height:calc(100vh - 72px);
  overflow:auto;padding:16px 20px 14px;border:0.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-panel);background:var(--dsw-specific-menu);
  box-shadow:var(--dsw-elevation-soft);color:var(--dsw-alias-label-primary);
  text-align:center;outline:none;animation:bw-rise 180ms ease-out;}
.bw-art{display:block;width:196px;height:196px;margin:0 auto 2px;}
.bw-art-img{display:block;width:300px;max-width:100%;height:auto;margin:0 auto 2px;
  transform-origin:center bottom;animation:bw-art-float 6s ease-in-out infinite;}
.bw-art-img--tall{width:280px;}
@keyframes bw-art-float{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.02)}}
.bw-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}
.bw-alert-title{margin:2px 0 6px;font-size:15px;font-weight:600;}
.bw-alert-amount{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.01em;}
.bw-alert-amount[data-tier="warn"]{color:var(--dsw-alias-state-warn-label);}
.bw-alert-amount[data-tier="critical"]{color:var(--dsw-alias-state-error-primary);}
.bw-alert-breakdown{margin-top:3px;font-size:11px;color:var(--dsw-alias-label-tertiary);}
.bw-alert-line{margin:9px 0 14px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary-dimmed);}
.bw-alert-actions{display:flex;gap:8px;justify-content:center;}
.bw-alert-primary{height:32px;padding:0 16px;border:none;border-radius:var(--dsw-radius-md);
  background:var(--dsw-alias-state-business-primary);color:#FFFFFF;
  font-family:inherit;font-size:13px;font-weight:500;line-height:1;cursor:pointer;}
.bw-alert-primary:hover{filter:brightness(1.06);}
.bw-alert-secondary{height:32px;padding:0 14px;border:0.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);
  font-family:inherit;font-size:13px;line-height:1;cursor:pointer;}
.bw-alert-primary:focus-visible,.bw-alert-secondary:focus-visible,.bw-alert-close:focus-visible{
  outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset:2px;}
.bw-alert-snooze{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:10px;
  font-size:11px;color:var(--dsw-alias-label-tertiary);cursor:pointer;user-select:none;-webkit-user-select:none;}
.bw-alert-close{position:absolute;top:8px;right:8px;display:grid;place-items:center;width:26px;height:26px;
  padding:0;border:none;border-radius:999px;background:transparent;
  color:var(--dsw-alias-label-tertiary);font-family:inherit;font-size:14px;line-height:1;cursor:pointer;}
.bw-alert-close:hover{background:var(--dsw-alias-interactive-bg-hover);}
@keyframes bw-fade{from{opacity:0}to{opacity:1}}
@keyframes bw-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes bw-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes bw-shiver{0%,100%{transform:rotate(-1.1deg)}50%{transform:rotate(1.1deg)}}
@keyframes bw-blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.12)}}
@keyframes bw-tear{0%{opacity:0;transform:translateY(-4px)}18%{opacity:1}100%{opacity:0;transform:translateY(26px)}}
@keyframes bw-dots{0%,100%{opacity:.3}50%{opacity:.85}}
.bw-art-head{transform-box:fill-box;transform-origin:center bottom;}
.bw-art--jar .bw-art-head{animation:bw-bob 6s ease-in-out infinite;}
.bw-art--bowl .bw-art-head{animation:bw-shiver 2.8s ease-in-out infinite;transform-origin:center top;}
.bw-art-eyes{transform-box:fill-box;transform-origin:center;animation:bw-blink 4.8s ease-in-out infinite;}
.bw-art-dots{animation:bw-dots 3.4s ease-in-out infinite;}
.bw-tear-a{transform-box:fill-box;transform-origin:center;animation:bw-tear 3s ease-in infinite;}
.bw-tear-b{transform-box:fill-box;transform-origin:center;animation:bw-tear 3s ease-in 1.5s infinite;}
@media (prefers-reduced-motion: reduce){
  .bw-alert,.bw-panel{animation:none;}
  .bw-art-head,.bw-art-eyes,.bw-art-dots,.bw-tear-a,.bw-tear-b{animation:none;}
  .bw-tear-a,.bw-tear-b{opacity:.9;}
  .bw-art-img{animation:none;}
}
.bw-settings-panel{position:relative;box-sizing:border-box;display:flex;flex-direction:column;
  width:min(760px,100%);height:min(560px,calc(100vh - 72px));border:0.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-panel);background:var(--dsw-specific-menu);box-shadow:var(--dsw-elevation-soft);
  color:var(--dsw-alias-label-primary);text-align:left;outline:none;overflow:hidden;animation:bw-rise 180ms ease-out;}
.bw-settings-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;
  padding:16px 18px 12px;border-bottom:0.5px solid var(--dsw-alias-border-l1);}
.bw-settings-title{font-size:15px;font-weight:600;line-height:20px;}
.bw-settings-sub{margin-top:3px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}
.bw-settings-close{flex:none;display:grid;place-items:center;width:26px;height:26px;padding:0;border:none;
  border-radius:999px;background:transparent;color:var(--dsw-alias-label-tertiary);font-family:inherit;
  font-size:14px;line-height:1;cursor:pointer;}
.bw-settings-close:hover{background:var(--dsw-alias-interactive-bg-hover);}
.bw-settings-body{flex:1;display:grid;grid-template-columns:190px minmax(0,1fr);min-height:0;}
.bw-settings-nav{overflow:auto;padding:8px;border-right:0.5px solid var(--dsw-alias-border-l1);}
.bw-navitem{display:block;width:100%;box-sizing:border-box;padding:8px 10px;border:none;
  border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary-dimmed);
  font-family:inherit;font-size:12.5px;line-height:18px;text-align:left;cursor:pointer;}
.bw-navitem:hover{background:var(--dsw-alias-interactive-bg-hover);}
.bw-navitem[data-active="true"]{background:var(--dsw-alias-interactive-bg-hover);
  color:var(--dsw-alias-label-primary);font-weight:600;}
.bw-settings-content{overflow:auto;padding:16px 18px;min-height:0;}
.bw-field + .bw-field{margin-top:18px;}
.bw-field-head{display:flex;align-items:baseline;gap:6px;}
.bw-field-label{font-size:12.5px;font-weight:600;}
.bw-field-hint{margin-top:4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}
.bw-field-input{display:flex;align-items:center;gap:6px;margin-top:8px;}
.bw-input{width:120px;box-sizing:border-box;height:30px;padding:0 8px;
  border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
  font-family:inherit;font-size:12.5px;font-variant-numeric:tabular-nums;outline:none;}
.bw-input[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary);}
.bw-unit{font-size:11px;color:var(--dsw-alias-label-tertiary);}
.bw-tag{padding:0 5px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);
  color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:16px;}
.bw-form-error{margin-top:12px;font-size:11px;line-height:16px;color:var(--dsw-alias-state-error-primary);}
.bw-form-ok{margin-top:12px;font-size:11px;line-height:16px;color:var(--dsw-alias-state-success-primary);}
.bw-settings-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:12px 18px;border-top:0.5px solid var(--dsw-alias-border-l1);}
.bw-foot-right{display:flex;gap:8px;}
.bw-btn-ghost{height:28px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary-dimmed);
  font-family:inherit;font-size:12px;line-height:1;cursor:pointer;}
.bw-btn-ghost:hover{background:var(--dsw-alias-interactive-bg-hover);}
.bw-btn-primary{height:28px;padding:0 12px;border:none;border-radius:var(--dsw-radius-sm);
  background:var(--dsw-alias-state-business-primary);color:#FFFFFF;font-family:inherit;
  font-size:12px;line-height:1;cursor:pointer;}
.bw-btn-primary:hover{filter:brightness(1.06);}
.bw-settings-close:focus-visible,.bw-navitem:focus-visible,.bw-input:focus-visible,
.bw-btn-ghost:focus-visible,.bw-btn-primary:focus-visible{
  outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset:2px;}
@media (max-width:640px){
  .bw-settings-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .bw-settings-nav{display:flex;gap:6px;border-right:none;
    border-bottom:0.5px solid var(--dsw-alias-border-l1);}
  .bw-navitem{width:auto;}
}
`

    /* ------------------------------------------------------------------ */
    /* components                                                          */
    /* ------------------------------------------------------------------ */

    function timeText(stamp) {
      if (typeof stamp !== 'number' || stamp <= 0) return ''
      try {
        return new Date(stamp).toLocaleTimeString()
      } catch {
        return ''
      }
    }

    function BalancePill(props) {
      const { useBalance, refresh, openTopUp, openSettings, hideZeroBonus } = props
      const usePreview = props.usePreview
      const setPreview = props.setPreview
      const t = typeof props.t === 'function' ? props.t : null
      const state = useBalance((value) => value)
      const previewTier = typeof usePreview === 'function' ? usePreview((value) => value) : null
      const useSession = props.useSession
      // Session-scoped: the chip refreshes when a turn starts and settles.
      const running = typeof useSession === 'function' ? useSession((snapshot) => snapshot.running) : undefined
      const previousRunning = React.useRef(running)
      React.useEffect(() => {
        const was = previousRunning.current
        previousRunning.current = running
        if (was === true && running !== true) {
          const handle = setTimeout(() => { void refresh() }, 800)
          return () => { clearTimeout(handle) }
        }
        if (was !== true && running === true) void refresh()
        return undefined
      }, [running, refresh])

      const text = (key, fallback) => {
        if (t !== null) {
          try {
            const translated = t(key)
            if (typeof translated === 'string' && translated !== '' && translated !== key) return translated
          } catch {
            /* fall through to the built-in copy */
          }
        }
        return (ZH[key] !== undefined ? ZH[key] : fallback) || fallback
      }

      const modules = []
      let aria = text('aria', 'DeepSeek 账号余额')
      if (state.phase === 'ready') {
        if (state.toppedUp !== null) {
          modules.push({ key: 'topup', label: text('balance', '余额'), value: formatMoney(state.toppedUp.value, state.toppedUp.currency) })
        }
        if (state.granted !== null && (!hideZeroBonus || state.granted.value > 0)) {
          modules.push({ key: 'bonus', label: text('bonus', '赠金'), value: formatMoney(state.granted.value, state.granted.currency) })
        }
        const summary = modules.map((entry) => entry.label + ' ' + entry.value).join('，')
        if (summary !== '') aria = summary
      } else {
        const label = text('balance', '余额')
        const value = state.phase === 'signed-out'
          ? text('signedOut', '未登录')
          : state.phase === 'failed' ? text('failed', '读取失败') : text('loading', '—')
        modules.push({ key: 'state', label, value })
        aria = label + ' ' + value
      }

      const topupText = state.toppedUp === null ? '—' : formatMoney(state.toppedUp.value, state.toppedUp.currency)
      const bonusText = state.granted === null ? '—' : formatMoney(state.granted.value, state.granted.currency)
      const totalText = state.total === null || state.total === undefined ? '—' : formatMoney(state.total, state.currency)
      const updatedText = state.updatedAt > 0 ? text('updated', '更新于') + ' ' + timeText(state.updatedAt) : ''
      const reasonText = state.reason === 'platform' ? text('reasonPlatform', '平台返回失败')
        : state.reason === 'network' ? text('reasonNetwork', '网络或超时')
          : state.reason === 'rejected' ? text('reasonRejected', '接口调用被拒绝')
            : state.reason === 'no-wallet' ? text('reasonNoWallet', '没有可读的钱包')
              : ''

      const tip = h('div', {
        className: 'bw-tip',
        onClick: (event) => { event.stopPropagation() },
      },
      h('div', { className: 'bw-row bw-total' },
        h('span', { className: 'bw-row-label' }, text('available', '可用合计')),
        h('span', { className: 'bw-row-value' }, totalText)),
      h('div', { className: 'bw-row' },
        h('span', { className: 'bw-row-label' }, text('balance', '余额')),
        h('span', { className: 'bw-row-value' }, topupText)),
      h('div', { className: 'bw-row' },
        h('span', { className: 'bw-row-label' }, text('bonus', '赠金')),
        h('span', { className: 'bw-row-value' }, bonusText)),
      reasonText === '' ? null : h('div', { className: 'bw-reason' },
        text('reason', '诊断') + '：' + reasonText),
      h('div', { className: 'bw-meta' },
        h('span', null, updatedText),
        h('span', { className: 'bw-actions' },
          h('button', {
            type: 'button',
            className: 'bw-btn',
            onClick: (event) => { event.stopPropagation(); void refresh() },
          }, text('refresh', '刷新')),
          h('button', {
            type: 'button',
            className: 'bw-btn',
            onClick: (event) => { event.stopPropagation(); openTopUp() },
          }, text('topUp', '充值')),
          h('button', {
            type: 'button',
            className: 'bw-btn',
            onClick: (event) => {
              event.stopPropagation()
              if (typeof openSettings === 'function') openSettings()
            },
          }, text('settings', '设置')),
          h('button', {
            type: 'button',
            className: 'bw-btn',
            onClick: (event) => {
              event.stopPropagation()
              // One steady button: each click alternates the two panels, so the
              // label never changes and the cycle cannot stall on one tier.
              if (typeof setPreview === 'function') setPreview(previewTier === 'warn' ? 'critical' : 'warn')
            },
          }, text('preview', '预览')))))

      return h('div', { className: 'bw-dock' },
        h('style', null, CSS),
        h('div', {
          className: 'bw-pill',
          role: 'button',
          tabIndex: 0,
          'data-phase': state.phase,
          'data-tier': state.tier === null ? undefined : state.tier,
          'aria-label': aria,
          onClick: () => { void refresh() },
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              void refresh()
            }
          },
        },
        h('span', { className: 'bw-dot' }),
        modules.map((entry) => h('span', { key: entry.key, className: 'bw-mod' },
          h('span', { className: 'bw-label' }, entry.label),
          h('span', { className: 'bw-num' }, entry.value))),
        tip))
    }

    /* The ¥2 warning illustration. Motion is CSS, so one frame is enough; the
       bytes are injected from assets/jar-warn.webp by the build step. */
    const WARN_IMAGE = 'data:image/webp;base64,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'

    /* The ¥0.10 warning illustration, injected the same way. */
    const BOWL_IMAGE = 'data:image/webp;base64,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'

    /* ------------------------------------------------------------------ */
    /* artwork                                                             */
    /* ------------------------------------------------------------------ */

    const INK = '#1E2140'
    const IRIS = '#2F5BB7'
    const HOOD = '#3D4C8C'
    const HOOD_DARK = '#33427E'
    const HOOD_LIGHT = '#5B6FB8'
    const ICE = '#A8C8F0'
    const PALE_ICE = '#D9E6FA'
    const CREAM = '#FFF8F0'
    const SKIN = '#FFF3E9'
    const HAIR = '#2B3A7A'
    const BLUSH = '#F6B8C4'
    const RICE = '#F5E6C8'
    const TEAR = '#9CC4F2'

    /** Gradients shared by both illustrations. */
    function artDefs() {
      return h('defs', null,
        h('linearGradient', { id: 'bw-hair', x1: '0', y1: '0', x2: '0', y2: '1' },
          h('stop', { offset: '0%', stopColor: '#2B3A7A' }),
          h('stop', { offset: '100%', stopColor: '#4A6BC4' })),
        h('linearGradient', { id: 'bw-bowl', x1: '0', y1: '0', x2: '0', y2: '1' },
          h('stop', { offset: '0%', stopColor: '#FFFFFF' }),
          h('stop', { offset: '100%', stopColor: '#DCE9FF' })))
    }

    /** Fur trim: a cream ring plus bumps, drawn behind the face. */
    function furRing() {
      const nodes = [h('ellipse', { key: 'ring', cx: 240, cy: 252, rx: 92, ry: 84, fill: CREAM })]
      for (let index = 0; index < 16; index += 1) {
        const angle = (index / 16) * Math.PI * 2
        nodes.push(h('circle', {
          key: 'fluff' + index,
          cx: Math.round(240 + Math.cos(angle) * 91),
          cy: Math.round(252 + Math.sin(angle) * 83),
          r: 9.5,
          fill: CREAM,
        }))
      }
      return nodes
    }

    /**
     * The whale-hooded head, drawn around a face centred on (240, 252).
     * @param mood - `dazed` for half-lidded eyes, `cry` for tears.
     * @param locks - `long` for the full fall of hair, `short` when a prop hides it.
     * @returns the head group without any outer transform.
     */
    function headGroup(mood, locks = 'long') {
      const nodes = []
      nodes.push(h('path', { key: 'spout', d: 'M236 118 C236 94 241 82 252 70', fill: 'none', stroke: ICE, strokeWidth: 9, strokeLinecap: 'round' }))
      nodes.push(h('ellipse', { key: 'splash1', cx: 251, cy: 57, rx: 13, ry: 16, fill: PALE_ICE }))
      nodes.push(h('ellipse', { key: 'splash2', cx: 274, cy: 72, rx: 8, ry: 10, fill: PALE_ICE }))
      nodes.push(h('path', { key: 'finL', d: 'M150 206 C112 196 80 214 84 242 C88 264 118 272 148 258 Z', fill: HOOD_DARK }))
      nodes.push(h('path', { key: 'finR', d: 'M330 206 C368 196 400 214 396 242 C392 264 362 272 332 258 Z', fill: HOOD_DARK }))
      nodes.push(h('ellipse', { key: 'hood', cx: 240, cy: 208, rx: 124, ry: 124, fill: HOOD }))
      nodes.push(h('ellipse', { key: 'sheen', cx: 206, cy: 162, rx: 82, ry: 54, fill: HOOD_LIGHT, opacity: 0.3 }))
      // Hair falls outside the hood on both sides, in front of the shoulders.
      if (locks === 'long') {
        nodes.push(h('path', { key: 'lockL', d: 'M170 232 C132 270 116 330 122 388 C126 418 146 432 160 420 C144 372 152 314 180 264 Z', fill: 'url(#bw-hair)' }))
        nodes.push(h('path', { key: 'lockR', d: 'M310 232 C348 270 364 330 358 388 C354 418 334 432 320 420 C336 372 328 314 300 264 Z', fill: 'url(#bw-hair)' }))
      } else {
        nodes.push(h('path', { key: 'lockL', d: 'M170 236 C148 268 138 300 142 324 C146 342 160 348 170 340 C158 314 162 280 182 258 Z', fill: 'url(#bw-hair)' }))
        nodes.push(h('path', { key: 'lockR', d: 'M310 236 C332 268 342 300 338 324 C334 342 320 348 310 340 C322 314 318 280 298 258 Z', fill: 'url(#bw-hair)' }))
      }
      nodes.push(h('ellipse', { key: 'whaleEyeL', cx: 176, cy: 134, rx: 5.5, ry: 7, fill: INK }))
      nodes.push(h('ellipse', { key: 'whaleEyeR', cx: 304, cy: 134, rx: 5.5, ry: 7, fill: INK }))
      nodes.push(h('ellipse', { key: 'whaleBlushL', cx: 160, cy: 162, rx: 10, ry: 5.5, fill: BLUSH, opacity: 0.85 }))
      nodes.push(h('ellipse', { key: 'whaleBlushR', cx: 320, cy: 162, rx: 10, ry: 5.5, fill: BLUSH, opacity: 0.85 }))
      for (const node of furRing()) nodes.push(node)
      nodes.push(h('ellipse', { key: 'face', cx: 240, cy: 252, rx: 80, ry: 74, fill: SKIN }))
      nodes.push(h('path', { key: 'bangs', d: 'M158 256 C158 200 196 182 240 182 C284 182 322 200 322 256 C312 236 300 248 290 232 C278 250 262 240 254 250 C244 236 234 250 226 240 C214 252 200 238 192 248 C180 234 168 242 158 256 Z', fill: HAIR }))
      nodes.push(h('ellipse', { key: 'blushL', cx: 190, cy: 286, rx: 11, ry: 5.5, fill: BLUSH, opacity: 0.55 }))
      nodes.push(h('ellipse', { key: 'blushR', cx: 290, cy: 286, rx: 11, ry: 5.5, fill: BLUSH, opacity: 0.55 }))

      if (mood === 'cry') {
        nodes.push(h('g', { key: 'eyes', className: 'bw-art-eyes' },
          h('ellipse', { key: 'lw', cx: 206, cy: 258, rx: 20, ry: 22, fill: '#FFFFFF' }),
          h('ellipse', { key: 'li', cx: 208, cy: 260, rx: 14, ry: 16, fill: IRIS }),
          h('ellipse', { key: 'lp', cx: 208, cy: 262, rx: 8, ry: 9.5, fill: INK }),
          h('circle', { key: 'lh', cx: 202, cy: 253, r: 5, fill: '#FFFFFF' }),
          h('circle', { key: 'lh2', cx: 214, cy: 267, r: 2.4, fill: '#FFFFFF' }),
          h('ellipse', { key: 'rw', cx: 274, cy: 258, rx: 20, ry: 22, fill: '#FFFFFF' }),
          h('ellipse', { key: 'ri', cx: 272, cy: 260, rx: 14, ry: 16, fill: IRIS }),
          h('ellipse', { key: 'rp', cx: 272, cy: 262, rx: 8, ry: 9.5, fill: INK }),
          h('circle', { key: 'rh', cx: 266, cy: 253, r: 5, fill: '#FFFFFF' }),
          h('circle', { key: 'rh2', cx: 278, cy: 267, r: 2.4, fill: '#FFFFFF' })))
        nodes.push(h('path', { key: 'browL', d: 'M184 234 C194 226 206 224 218 228', fill: 'none', stroke: HAIR, strokeWidth: 4.5, strokeLinecap: 'round' }))
        nodes.push(h('path', { key: 'browR', d: 'M296 234 C286 226 274 224 262 228', fill: 'none', stroke: HAIR, strokeWidth: 4.5, strokeLinecap: 'round' }))
        nodes.push(h('path', { key: 'mouth', d: 'M233 299 Q240 292 247 299', fill: 'none', stroke: INK, strokeWidth: 3.4, strokeLinecap: 'round' }))
        nodes.push(h('path', { key: 'tearA', className: 'bw-tear-a', d: 'M198 280 C203 287 205 291 205 294 A7 7 0 0 1 191 294 C191 291 193 287 198 280 Z', fill: TEAR }))
        nodes.push(h('path', { key: 'tearB', className: 'bw-tear-b', d: 'M282 280 C287 287 289 291 289 294 A7 7 0 0 1 275 294 C275 291 277 287 282 280 Z', fill: TEAR }))
      } else {
        nodes.push(h('g', { key: 'eyes' },
          h('ellipse', { key: 'lw', cx: 206, cy: 258, rx: 19, ry: 20, fill: '#FFFFFF' }),
          h('ellipse', { key: 'li', cx: 206, cy: 262, rx: 12, ry: 13, fill: IRIS }),
          h('ellipse', { key: 'lp', cx: 206, cy: 264, rx: 7, ry: 8, fill: INK }),
          h('circle', { key: 'lh', cx: 201, cy: 258, r: 4, fill: '#FFFFFF' }),
          h('ellipse', { key: 'rw', cx: 274, cy: 258, rx: 19, ry: 20, fill: '#FFFFFF' }),
          h('ellipse', { key: 'ri', cx: 274, cy: 262, rx: 12, ry: 13, fill: IRIS }),
          h('ellipse', { key: 'rp', cx: 274, cy: 264, rx: 7, ry: 8, fill: INK }),
          h('circle', { key: 'rh', cx: 269, cy: 258, r: 4, fill: '#FFFFFF' })))
        // A soft lid that opens in the middle: drowsy rather than cross.
        nodes.push(h('path', { key: 'lidL', d: 'M187 256 Q206 248 225 256 L225 236 L187 236 Z', fill: SKIN }))
        nodes.push(h('path', { key: 'lidR', d: 'M255 256 Q274 248 293 256 L293 236 L255 236 Z', fill: SKIN }))
        nodes.push(h('path', { key: 'lashL', d: 'M187 256 Q206 248 225 256', fill: 'none', stroke: HAIR, strokeWidth: 3, strokeLinecap: 'round' }))
        nodes.push(h('path', { key: 'lashR', d: 'M255 256 Q274 248 293 256', fill: 'none', stroke: HAIR, strokeWidth: 3, strokeLinecap: 'round' }))
        nodes.push(h('ellipse', { key: 'mouth', cx: 240, cy: 300, rx: 4.6, ry: 5.2, fill: INK }))
      }
      return h('g', null, nodes)
    }

    /** Amber tier: leaning over the rice jar, staring at the last layer of grain. */
    function JarArt() {
      return h('svg', { className: 'bw-art bw-art--jar', viewBox: '0 0 480 480', 'aria-hidden': 'true' },
        artDefs(),
        h('path', { key: 'jarBody', d: 'M96 320 C96 320 100 424 118 444 C152 474 328 474 362 444 C380 424 384 320 384 320 Z', fill: '#F3F7FF' }),
        h('path', { key: 'jarBand1', d: 'M99 352 C150 366 330 366 381 352 L381 366 C330 380 150 380 99 366 Z', fill: PALE_ICE }),
        h('path', { key: 'jarBand2', d: 'M104 410 C154 422 326 422 376 410 L374 422 C324 434 156 434 106 422 Z', fill: PALE_ICE }),
        h('ellipse', { key: 'opening', cx: 240, cy: 320, rx: 150, ry: 32, fill: PALE_ICE }),
        h('ellipse', { key: 'openingShade', cx: 240, cy: 314, rx: 142, ry: 25, fill: '#BFD4F0' }),
        h('ellipse', { key: 'rice', cx: 240, cy: 331, rx: 118, ry: 15, fill: RICE }),
        h('ellipse', { key: 'riceTop', cx: 240, cy: 327, rx: 96, ry: 9, fill: '#FFF3DA' }),
        h('ellipse', { key: 'grain1', cx: 196, cy: 335, rx: 4, ry: 2.6, fill: '#E8D3A8', transform: 'rotate(-18 196 335)' }),
        h('ellipse', { key: 'grain2', cx: 262, cy: 337, rx: 4, ry: 2.6, fill: '#E8D3A8', transform: 'rotate(22 262 337)' }),
        h('ellipse', { key: 'grain3', cx: 300, cy: 331, rx: 3.4, ry: 2.2, fill: '#E8D3A8', transform: 'rotate(-6 300 331)' }),
        h('g', { key: 'headSlot', transform: 'translate(0 -8)' },
          h('g', { className: 'bw-art-head' }, headGroup('dazed', 'short'))),
        h('path', { key: 'rimFront', d: 'M90 320 Q240 384 390 320 L374 320 Q240 364 106 320 Z', fill: CREAM }),
        h('ellipse', { key: 'cuffL', cx: 126, cy: 321, rx: 26, ry: 14, fill: CREAM }),
        h('ellipse', { key: 'cuffR', cx: 354, cy: 321, rx: 26, ry: 14, fill: CREAM }),
        h('ellipse', { key: 'pawL', cx: 126, cy: 331, rx: 17, ry: 11, fill: SKIN }),
        h('ellipse', { key: 'pawR', cx: 354, cy: 331, rx: 17, ry: 11, fill: SKIN }),
        h('g', { key: 'dots', className: 'bw-art-dots', fill: HOOD_LIGHT },
          h('circle', { key: 'd1', cx: 356, cy: 122, r: 5 }),
          h('circle', { key: 'd2', cx: 378, cy: 104, r: 6.5 }),
          h('circle', { key: 'd3', cx: 402, cy: 82, r: 8 })))
    }

    /** Red tier: sobbing over an empty blue-and-white bowl with a whale mark. */
    function BowlArt() {
      return h('svg', { className: 'bw-art bw-art--bowl', viewBox: '0 0 480 480', 'aria-hidden': 'true' },
        artDefs(),
        h('path', { key: 'torso', d: 'M150 436 C150 336 186 292 240 292 C294 292 330 336 330 436 Z', fill: HAIR }),
        h('path', { key: 'torsoSheen', d: 'M186 436 C186 356 208 316 240 316 C272 316 294 356 294 436 Z', fill: '#34447F', opacity: 0.5 }),
        h('g', { key: 'headSlot', transform: 'translate(240 230) scale(0.8) translate(-240 -242)' },
          h('g', { className: 'bw-art-head' }, headGroup('cry'))),
        h('path', { key: 'scarf', d: 'M170 300 C204 320 276 320 310 300 L318 330 C282 352 198 352 162 330 Z', fill: CREAM }),
        h('path', { key: 'scarfStripe', d: 'M180 310 C210 326 270 326 300 310 L302 318 C270 334 210 334 178 318 Z', fill: PALE_ICE }),
        h('path', { key: 'armL', d: 'M166 336 C140 356 130 386 140 408 L188 398 C180 380 186 362 200 350 Z', fill: HAIR }),
        h('path', { key: 'armR', d: 'M314 336 C340 356 350 386 340 408 L292 398 C300 380 294 362 280 350 Z', fill: HAIR }),
        h('path', { key: 'bowlBody', d: 'M134 382 C134 382 138 470 240 476 C342 470 346 382 346 382 Z', fill: 'url(#bw-bowl)' }),
        h('ellipse', { key: 'rim', cx: 240, cy: 382, rx: 106, ry: 24, fill: CREAM }),
        h('ellipse', { key: 'rimInner', cx: 240, cy: 382, rx: 92, ry: 17, fill: PALE_ICE }),
        h('ellipse', { key: 'rimEmpty', cx: 240, cy: 383, rx: 76, ry: 11, fill: '#EFF6FF' }),
        h('path', { key: 'rimGlint', d: 'M186 378 C196 374 214 373 228 374', fill: 'none', stroke: '#FFFFFF', strokeWidth: 3, strokeLinecap: 'round', opacity: 0.9 }),
        h('path', { key: 'bowlLine', d: 'M176 408 C202 416 278 416 304 408 L303 414 C278 422 202 422 177 414 Z', fill: PALE_ICE }),
        h('path', { key: 'bowlWhaleBody', d: 'M196 444 C196 430 208 422 222 425 C231 416 251 416 260 425 C274 422 286 430 284 442 C281 452 258 456 240 453 C220 457 198 454 196 444 Z', fill: HOOD }),
        h('path', { key: 'bowlWhaleTail', d: 'M282 438 C294 428 306 431 306 440 C306 449 294 452 283 446 Z', fill: HOOD }),
        h('circle', { key: 'bowlWhaleEye', cx: 212, cy: 434, r: 2.8, fill: CREAM }),
        h('ellipse', { key: 'pawL', cx: 152, cy: 381, rx: 20, ry: 14, fill: SKIN }),
        h('ellipse', { key: 'pawR', cx: 328, cy: 381, rx: 20, ry: 14, fill: SKIN }))
    }

    /* ------------------------------------------------------------------ */
    /* alert panel                                                         */
    /* ------------------------------------------------------------------ */

    /** Read one localized string through the slot's `t`, else the built-in copy. */
    function translate(t, key, fallback) {
      if (typeof t === 'function') {
        try {
          const value = t(key)
          if (typeof value === 'string' && value !== '' && value !== key) return value
        } catch {
          /* fall through */
        }
      }
      return ZH[key] !== undefined ? ZH[key] : fallback
    }

    function AlertPanel(props) {
      const { tier, state, texts, onClose, onTopUp, onSnooze } = props
      const panel = React.useRef(null)
      const restore = React.useRef(null)
      const [artBroken, setArtBroken] = React.useState(false)

      React.useEffect(() => {
        restore.current = typeof document === 'undefined' ? null : document.activeElement
        const node = panel.current
        if (node !== null && typeof node.focus === 'function') node.focus()
        return () => {
          const previous = restore.current
          if (previous !== null && typeof previous.focus === 'function') {
            try {
              previous.focus()
            } catch {
              /* the original control may be gone */
            }
          }
        }
      }, [])

      React.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          onClose()
        }
        document.addEventListener('keydown', onKey)
        return () => { document.removeEventListener('keydown', onKey) }
      }, [onClose])

      const trap = (event) => {
        if (event.key !== 'Tab') return
        const node = panel.current
        if (node === null) return
        const items = node.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }

      const amount = state.total === null || state.total === undefined ? '—' : formatMoney(state.total, state.currency)
      const topped = state.toppedUp === null ? '—' : formatMoney(state.toppedUp.value, state.toppedUp.currency)
      const granted = state.granted === null ? '—' : formatMoney(state.granted.value, state.granted.currency)
      const title = tier === 'critical' ? texts.critTitle : texts.warnTitle
      const line = tier === 'critical' ? texts.critLine : texts.warnLine

      return h('div', { className: 'bw-alert', onClick: onClose },
        h('div', {
          className: 'bw-panel',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': title,
          tabIndex: -1,
          ref: panel,
          onClick: (event) => { event.stopPropagation() },
          onKeyDown: trap,
        },
        h('style', null, CSS),
        h('button', { type: 'button', className: 'bw-alert-close', onClick: onClose, 'aria-label': texts.close }, '✕'),
        tier === 'critical'
          ? (artBroken ? h(BowlArt) : h('img', {
            className: 'bw-art-img bw-art-img--tall',
            src: BOWL_IMAGE,
            alt: '',
            'aria-hidden': 'true',
            draggable: false,
            onError: () => { setArtBroken(true) },
          }))
          : (artBroken ? h(JarArt) : h('img', {
            className: 'bw-art-img',
            src: WARN_IMAGE,
            alt: '',
            'aria-hidden': 'true',
            draggable: false,
            onError: () => { setArtBroken(true) },
          })),
        h('div', { className: 'bw-alert-title' }, title),
        h('div', { className: 'bw-alert-amount', 'data-tier': tier }, amount),
        h('div', { className: 'bw-alert-breakdown' }, texts.balance + ' ' + topped + ' · ' + texts.bonus + ' ' + granted),
        // Both illustrations speak their line in the bubble, so the copy stays
        // available to screen readers without repeating itself on screen.
        h('span', { className: 'bw-sr' }, line),
        h('div', { className: 'bw-alert-actions' },
          h('button', { type: 'button', className: 'bw-alert-primary', onClick: onTopUp }, texts.topUp),
          h('button', { type: 'button', className: 'bw-alert-secondary', onClick: onClose }, texts.ok)),
        h('label', { className: 'bw-alert-snooze' },
          h('input', { type: 'checkbox', onChange: (event) => { if (event.target.checked) onSnooze() } }),
          h('span', null, texts.snooze))))
    }

    /**
     * The settings surface: a left rail of modules plus a scrollable pane, laid
     * out like the host's own settings page. Only the thresholds module exists
     * today, but the rail is a list so a second module is one more row.
     */
    function SettingsPanel(props) {
      const { config, settings, onSave, onReset, onClose } = props
      const t = typeof props.t === 'function' ? props.t : null
      const text = (key, fallback) => translate(t, key, fallback)
      const panel = React.useRef(null)
      const restore = React.useRef(null)
      const defaults = { warnCny: config.warnCny, alertCny: config.alertCny }
      const initial = settings === null || settings === undefined ? defaults : settings
      const [warn, setWarn] = React.useState(String(initial.warnCny))
      const [alert, setAlert] = React.useState(String(initial.alertCny))
      const [error, setError] = React.useState(null)
      const [saved, setSaved] = React.useState(false)

      React.useEffect(() => {
        restore.current = typeof document === 'undefined' ? null : document.activeElement
        const node = panel.current
        if (node !== null && typeof node.focus === 'function') node.focus()
        return () => {
          const previous = restore.current
          if (previous !== null && typeof previous.focus === 'function') {
            try {
              previous.focus()
            } catch {
              /* the original control may be gone */
            }
          }
        }
      }, [])

      React.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          onClose()
        }
        document.addEventListener('keydown', onKey)
        return () => { document.removeEventListener('keydown', onKey) }
      }, [onClose])

      const trap = (event) => {
        if (event.key !== 'Tab') return
        const node = panel.current
        if (node === null) return
        const items = node.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }

      const submit = () => {
        const result = sanitizeThresholds({ warnCny: warn, alertCny: alert })
        if (!result.ok) {
          setError(result.error)
          setSaved(false)
          return
        }
        setError(null)
        onSave(result.value)
        setSaved(true)
      }

      const reset = () => {
        onReset()
        setWarn(String(defaults.warnCny))
        setAlert(String(defaults.alertCny))
        setError(null)
        setSaved(true)
      }

      const orderError = error === 'order'
      const numberError = error === 'number'

      const field = (key, labelText, hintText, value, setValue, invalid) => h('div', { className: 'bw-field' },
        h('div', { className: 'bw-field-head' },
          h('span', { className: 'bw-field-label' }, labelText),
          h('span', { className: 'bw-tag' }, text('defaultTag', '默认') + ' ¥' + defaults[key])),
        h('div', { className: 'bw-field-hint' }, hintText),
        h('div', { className: 'bw-field-input' },
          h('input', {
            className: 'bw-input',
            type: 'number',
            inputMode: 'decimal',
            step: '0.01',
            min: '0',
            value,
            'aria-label': labelText,
            'aria-invalid': invalid ? 'true' : 'false',
            onChange: (event) => {
              setValue(event.target.value)
              setSaved(false)
              setError(null)
            },
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submit()
              }
            },
          }),
          h('span', { className: 'bw-unit' }, text('unit', '元'))))

      return h('div', { className: 'bw-alert', onClick: onClose },
        h('div', {
          className: 'bw-settings-panel',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': text('settingsTitle', '余额预警设置'),
          tabIndex: -1,
          ref: panel,
          onClick: (event) => { event.stopPropagation() },
          onKeyDown: trap,
        },
        h('style', null, CSS),
        h('div', { className: 'bw-settings-head' },
          h('div', null,
            h('div', { className: 'bw-settings-title' }, text('settingsTitle', '余额预警设置')),
            h('div', { className: 'bw-settings-sub' }, text('settingsSubtitle', '不设置时使用插件自带的默认阈值，改动立即生效。'))),
          h('button', {
            type: 'button',
            className: 'bw-settings-close',
            onClick: onClose,
            'aria-label': text('close', '关闭'),
          }, '✕')),
        h('div', { className: 'bw-settings-body' },
          h('nav', { className: 'bw-settings-nav', 'aria-label': text('settingsTitle', '余额预警设置') },
            h('button', {
              type: 'button',
              className: 'bw-navitem',
              'data-active': 'true',
              'aria-current': 'true',
            }, text('settingsModules', '预警阈值'))),
          h('div', { className: 'bw-settings-content' },
            field('warnCny',
              text('warnLabel', '初级预警（米缸）'),
              text('warnHint', '余额低于这个值时提示「米缸快没米了」。'),
              warn, setWarn, numberError || orderError),
            field('alertCny',
              text('alertLabel', '严重预警（空碗）'),
              text('alertHint', '余额低于这个值时提示「一粒米都不剩了」。'),
              alert, setAlert, numberError || orderError),
            orderError ? h('div', { className: 'bw-form-error' }, text('errOrder', '严重预警必须低于初级预警')) : null,
            numberError ? h('div', { className: 'bw-form-error' }, text('errNumber', '请填写有效的数字')) : null,
            saved && error === null ? h('div', { className: 'bw-form-ok' }, text('saved', '已保存，立即生效')) : null)),
        h('div', { className: 'bw-settings-foot' },
          h('button', { type: 'button', className: 'bw-btn-ghost', onClick: reset }, text('restoreDefault', '恢复默认')),
          h('div', { className: 'bw-foot-right' },
            h('button', { type: 'button', className: 'bw-btn-ghost', onClick: onClose }, text('cancel', '取消')),
            h('button', { type: 'button', className: 'bw-btn-primary', onClick: submit }, text('save', '保存'))))))
    }

    function AlertHost(props) {
      const { useBalance, openTopUp, config } = props
      const t = typeof props.t === 'function' ? props.t : null
      const state = useBalance((value) => value)
      const requested = typeof props.usePreview === 'function' ? props.usePreview((value) => value) : null
      const settings = typeof props.useSettings === 'function' ? props.useSettings((value) => value) : null
      const settingsOpen = typeof props.useSettingsOpen === 'function' ? props.useSettingsOpen((value) => value) : false
      const [tier, setTier] = React.useState(null)
      const memory = React.useRef({ armed: true, shownTier: null, shownAt: 0, snoozed: false })
      // Thresholds a user edited in the settings panel win over the shipped
      // config; the identity is memoized so the alert effect does not refire.
      const live = React.useMemo(() => mergeThresholds(config, settings), [config, settings])

      // The chip's "看预警" button asks for one panel explicitly; this is how a
      // user checks what the alarm looks like before it ever fires.
      React.useEffect(() => {
        if (requested === null) return
        setTier(requested)
      }, [requested])

      React.useEffect(() => {
        const memoryRef = memory.current
        if (memoryRef.snoozed) return
        const next = evaluateAlert(state, memoryRef, live, Date.now())
        if (next === null) return
        const shared = readSharedAlert()
        if (shared !== null && shared.tier === next && Date.now() - shared.at < 30000) return
        writeSharedAlert(next, Date.now())
        setTier((current) => (current === 'critical' ? current : next))
      }, [state, live])

      if (settingsOpen) {
        return h(SettingsPanel, {
          config,
          settings,
          onSave: props.onSaveSettings,
          onReset: props.onResetSettings,
          onClose: props.onCloseSettings,
          t,
        })
      }

      if (tier === null) return null

      return h(AlertPanel, {
        tier,
        state,
        texts: {
          warnTitle: translate(t, 'warnTitle', '米缸快见底了'),
          warnLine: translate(t, 'warnLine', '主人，米缸快没米了…'),
          critTitle: translate(t, 'critTitle', '一粒米都不剩了'),
          critLine: translate(t, 'critLine', '呜…碗底都刮干净了，我真的没饭吃了'),
          balance: translate(t, 'balance', '余额'),
          bonus: translate(t, 'bonus', '赠金'),
          topUp: translate(t, 'topUp', '充值'),
          ok: translate(t, 'ok', '我知道了'),
          snooze: translate(t, 'snooze', '本次不再提醒'),
          close: translate(t, 'close', '关闭'),
        },
        onClose: () => {
          // Leave the preview slot where it is: closing must not rewind the
          // cycle, otherwise the next click would show the same panel again.
          setTier(null)
        },
        onTopUp: () => {
          setTier(null)
          openTopUp()
        },
        onSnooze: () => {
          memory.current.snoozed = true
          setTier(null)
        },
      })
    }

    /* ------------------------------------------------------------------ */
    /* plugin                                                              */
    /* ------------------------------------------------------------------ */

    return {
      inject: ['slots', 'locale', 'remote', 'remote.account'],
      /** Pure helpers exposed for the unit test (unused by the host). */
      __test: {
        formatMoney,
        tierOf,
        normalize,
        evaluateAlert,
        sameState,
        blankState,
        sanitizeThresholds,
        mergeThresholds,
        SettingsPanel,
        JarArt,
        BowlArt,
      },
      apply(ctx) {
        const config = readConfig()
        const store = createStore(blankState())
        const previewStore = createStore(null)
        // The user's own thresholds, or null while the shipped config rules.
        const settingsStore = createStore(readStoredThresholds())
        const settingsOpenStore = createStore(false)
        let disposed = false
        let inflight = false
        let failures = 0
        let timer = null

        /** Shipped config with any saved override merged on top. */
        const effective = () => mergeThresholds(config, settingsStore.getSnapshot())

        /**
         * Persist one override (or clear it) and re-band the current reading, so
         * the chip colour and the next alert use the new lines immediately.
         * @param next - `{ warnCny, alertCny }` or null to restore the defaults.
         */
        const applySettings = (next) => {
          if (next === null) clearStoredThresholds()
          else writeStoredThresholds(next)
          settingsStore.set(next)
          const state = store.getSnapshot()
          if (state.phase !== 'ready') return
          const tier = tierOf(state.total, state.currency, effective())
          if (tier !== state.tier) publish({ ...state, tier })
        }

        const metadata = () => {
          let locale = 'zh'
          try {
            const active = ctx.locale.getSnapshot().active
            if (typeof active === 'string' && active !== '') locale = active
          } catch {
            /* keep the default */
          }
          const accountUi = typeof ctx.get === 'function' ? ctx.get('accountUi') : undefined
          if (accountUi && typeof accountUi.clientMetadata === 'function') {
            try {
              return accountUi.clientMetadata(locale)
            } catch {
              /* fall through to the local shape */
            }
          }
          let version = '0.0.0'
          try {
            if (typeof process !== 'undefined' && process && process.env && typeof process.env.DSH_CLIENT_VERSION === 'string') {
              version = process.env.DSH_CLIENT_VERSION
            }
          } catch {
            /* keep the fallback */
          }
          return { version, locale, timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 }
        }

        const publish = (next) => {
          if (!sameState(store.getSnapshot(), next)) store.set(next)
        }

        const refresh = async () => {
          if (disposed || inflight) return
          inflight = true
          try {
            // Remote methods answer with an envelope: `{ ok: true, value }` or a
            // failure record. The chip reads the value, never the envelope.
            const response = await ctx.remote.account.getBalance(metadata())
            if (disposed) return
            if (!response || response.ok !== true) {
              failures += 1
              console.error('[balance-watch] balance call rejected', response)
              const previousState = store.getSnapshot()
              if (previousState.phase === 'ready') publish({ ...previousState, stale: true, reason: 'rejected' })
              else publish({ ...blankState(), phase: 'failed', updatedAt: Date.now(), reason: 'rejected' })
              return
            }
            failures = 0
            publish(normalize(response.value, effective()))
          } catch (error) {
            if (disposed) return
            failures += 1
            console.error('[balance-watch] balance read failed', error)
            const previous = store.getSnapshot()
            // A failed read keeps the last known number; it never writes zero.
            if (previous.phase === 'ready') publish({ ...previous, stale: true, reason: 'network' })
            else publish({ ...blankState(), phase: 'failed', updatedAt: Date.now(), reason: 'network' })
          } finally {
            inflight = false
          }
        }

        const schedule = () => {
          if (disposed) return
          const base = Math.max(15, config.pollIntervalSeconds) * 1000
          const delay = failures === 0 ? base : Math.min(base * Math.pow(2, Math.min(failures, 4)), 300000)
          timer = setTimeout(() => {
            timer = null
            void refresh().then(() => { schedule() })
          }, delay)
        }

        ctx.effect(() => {
          schedule()
          void refresh()
          return () => {
            disposed = true
            if (timer !== null) clearTimeout(timer)
            timer = null
          }
        }, 'balance-watch: poller')

        ctx.effect(() => {
          const wake = () => {
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
            void refresh()
          }
          document.addEventListener('visibilitychange', wake)
          window.addEventListener('focus', wake)
          return () => {
            document.removeEventListener('visibilitychange', wake)
            window.removeEventListener('focus', wake)
          }
        }, 'balance-watch: foreground refresh')

        // Turn boundaries come from the shared session-status source, which the
        // Session domain fills from `api-session/status`. Reading the service
        // directly keeps this trigger independent of any slot's props.
        ctx.effect(() => {
          const uiSession = typeof ctx.get === 'function' ? ctx.get('uiSession') : undefined
          const source = uiSession && uiSession.sessionStatus
          if (source === undefined || source === null || typeof source.subscribe !== 'function') return () => {}
          let previous = countRunning(source.getSnapshot())
          let first = null
          let second = null
          const clear = () => {
            if (first !== null) clearTimeout(first)
            if (second !== null) clearTimeout(second)
            first = null
            second = null
          }
          // A finished turn is billed a moment later, so read twice: once when
          // the run state settles and once after the Platform has caught up.
          const settle = () => {
            clear()
            first = setTimeout(() => { first = null; void refresh() }, 900)
            second = setTimeout(() => { second = null; void refresh() }, 6000)
          }
          const stop = source.subscribe(() => {
            const next = countRunning(source.getSnapshot())
            const was = previous
            previous = next
            if (was > 0 && next === 0) settle()
            else if (was === 0 && next > 0) {
              clear()
              void refresh()
            }
          })
          return () => {
            stop()
            clear()
          }
        }, 'balance-watch: turn transitions')

        ctx.on('account-ui/change', () => { void refresh() })

        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'balance-watch: dictionaries')

        const openTopUp = () => {
          void (async () => {
            try {
              const response = await ctx.remote.account.getState()
              const view = response && response.ok === true ? response.value : null
              const url = view && view.links && view.links.topUpUrl
              if (typeof url !== 'string' || url === '') return
              window.open(url, '_blank', 'noopener,noreferrer')
            } catch (error) {
              console.error('[balance-watch] top-up link failed', error)
            }
          })()
        }

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock',
          id: 'balance-watch',
          order: 50,
          locale: NS,
          inject: () => ({
            hooks: { balance: store, preview: previewStore },
            refresh,
            openTopUp,
            openSettings: () => {
              previewStore.set(null)
              settingsOpenStore.set(true)
            },
            setPreview: (value) => { previewStore.set(value) },
            hideZeroBonus: config.hideZeroBonus,
          }),
        }, BalancePill))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'balance-watch.alert',
          order: 900,
          locale: NS,
          inject: () => ({
            hooks: {
              balance: store,
              preview: previewStore,
              settings: settingsStore,
              settingsOpen: settingsOpenStore,
            },
            openTopUp,
            setPreview: (value) => { previewStore.set(value) },
            config,
            onSaveSettings: applySettings,
            onResetSettings: () => applySettings(null),
            onCloseSettings: () => settingsOpenStore.set(false),
          }),
        }, AlertHost))
      },
    }
  },
})
