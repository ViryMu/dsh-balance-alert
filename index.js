/**
 * Host half of the balance-watch bundle: validate the row's config once and
 * publish it to the Web page. The browser half owns every read, timer, and
 * pixel; this file never touches credentials or the network.
 *
 * Notification only: nothing here writes session events or prompts.
 */

/** Page-global that carries the validated config to the client module. */
export const CONFIG_GLOBAL = '__DSH_BALANCE_WATCH_CONFIG__'

/** Values used when the patch omits or mistypes a field. */
const DEFAULTS = Object.freeze({
  warnCny: 2,
  alertCny: 0.1,
  pollIntervalSeconds: 60,
  criticalRemindMinutes: 30,
  hideZeroBonus: false,
})

/**
 * Read a finite number, or fall back.
 * @param value - raw configured value.
 * @param fallback - value used when the input is not a finite number.
 * @returns the configured number or the fallback.
 */
function finiteOr(value, fallback) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Normalize one raw row config.
 * @param raw - the patch row's `config` value.
 * @returns every field filled and clamped.
 */
export function resolveConfig(raw) {
  const input = raw !== null && typeof raw === 'object' ? raw : {}
  const alertCny = Math.max(0, finiteOr(input.alertCny, DEFAULTS.alertCny))
  const warnCny = Math.max(0, finiteOr(input.warnCny, DEFAULTS.warnCny))
  return {
    // The warn line must stay above the red line, otherwise one tier would
    // shadow the other and the jar warning could never appear.
    warnCny: warnCny > alertCny ? warnCny : Math.max(DEFAULTS.warnCny, alertCny * 20),
    alertCny,
    pollIntervalSeconds: Math.max(15, Math.round(finiteOr(input.pollIntervalSeconds, DEFAULTS.pollIntervalSeconds))),
    criticalRemindMinutes: Math.max(0, Math.round(finiteOr(input.criticalRemindMinutes, DEFAULTS.criticalRemindMinutes))),
    hideZeroBonus: input.hideZeroBonus === true,
  }
}

/**
 * Publish the resolved config into every rendered page.
 * @param ctx - Host plugin context.
 * @param config - raw row config from the bundle patch.
 */
export function apply(ctx, config) {
  const resolved = resolveConfig(config)
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'global', name: CONFIG_GLOBAL, value: resolved })
  })
}
