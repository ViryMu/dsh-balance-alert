/**
 * Pure-logic tests for the balance chip and its two warning tiers.
 *
 * The browser bundle is a classic script that registers itself with the page's
 * module loader, so the test evaluates it in a sandbox with a stub loader and a
 * stub React, then reaches the helpers through the module's `__test` export.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

let entry = null
const sandbox = {
  console,
  Date,
  Math,
  window: {
    __ModuleLoader__: {
      load: (value) => { entry = value },
    },
  },
  localStorage: {
    store: new Map(),
    getItem(key) { return this.store.has(key) ? this.store.get(key) : null },
    setItem(key, value) { this.store.set(key, value) },
  },
  __DSH_BALANCE_WATCH_CONFIG__: { warnCny: 2, alertCny: 0.1, pollIntervalSeconds: 60, criticalRemindMinutes: 30, hideZeroBonus: false },
}
runInContext(source, createContext(sandbox))

const reactStub = {
  createElement: () => null,
  useEffect: () => undefined,
  useRef: (value) => ({ current: value }),
  useState: (value) => [value, () => undefined],
}

const module = entry.factory((id) => (id === 'react' ? reactStub : undefined))
const { formatMoney, tierOf, normalize, evaluateAlert } = module.__test

const CONFIG = { warnCny: 2, alertCny: 0.1, criticalRemindMinutes: 30 }

test('formatMoney follows the account page display rules', () => {
  assert.equal(formatMoney(0, 'CNY'), '¥0.00')
  assert.equal(formatMoney(0.001, 'CNY'), '<¥0.01')
  assert.equal(formatMoney(0.01, 'CNY'), '¥0.01')
  assert.equal(formatMoney(12.345, 'CNY'), '¥12.34')
  assert.equal(formatMoney(1234.5, 'CNY'), '¥1,234.50')
  assert.equal(formatMoney(0.08, 'CNY'), '¥0.08')
  assert.equal(formatMoney(3, 'USD'), '$3.00')
  assert.equal(formatMoney(Number.NaN, 'CNY'), null)
})

test('tierOf splits the bands and ignores non-CNY balances', () => {
  assert.equal(tierOf(0.05, 'CNY', CONFIG), 'critical')
  assert.equal(tierOf(0.1, 'CNY', CONFIG), 'warn')
  assert.equal(tierOf(1.99, 'CNY', CONFIG), 'warn')
  assert.equal(tierOf(2, 'CNY', CONFIG), 'safe')
  assert.equal(tierOf(1.99, 'USD', CONFIG), null)
})

test('normalize keeps a missing account distinct from a failed read', () => {
  assert.equal(normalize(null, CONFIG).phase, 'signed-out')
  assert.equal(normalize({ status: 'failed' }, CONFIG).phase, 'failed')
  assert.equal(normalize({ status: 'ready', value: [], bonusWallets: [] }, CONFIG).phase, 'failed')

  const ready = normalize({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '12.3400' }],
    bonusWallets: [{ currency: 'CNY', balance: '1.00' }],
  }, CONFIG)
  assert.equal(ready.phase, 'ready')
  assert.equal(ready.total, 13.34)
  assert.equal(ready.tier, 'safe')

  const subCent = normalize({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '0E-16' }],
    bonusWallets: [],
  }, CONFIG)
  assert.equal(subCent.total, 0)
  assert.equal(subCent.tier, 'critical')
})

test('crossing the amber line warns once and re-arms only above warn x 1.2', () => {
  const memory = { armed: true, shownTier: null, shownAt: 0, snoozed: false }
  const call = (total, now) => evaluateAlert(normalize({
    status: 'ready',
    value: [{ currency: 'CNY', balance: String(total) }],
    bonusWallets: [],
  }, CONFIG), memory, CONFIG, now)

  assert.equal(call(3, 0), null)
  assert.equal(memory.armed, true)

  assert.equal(call(1.5, 1000), 'warn')
  assert.equal(memory.armed, false)

  // Still in the amber band: quiet, no repeat.
  assert.equal(call(1.4, 2000), null)

  // Falling into the red band escalates even though the amber panel was shown.
  assert.equal(call(0.05, 3000), 'critical')
  // Still red: quiet until the cooldown elapses.
  assert.equal(call(0.04, 60000), null)
  // Thirty minutes later the red band may remind again.
  assert.equal(call(0.04, 3000 + 30 * 60000), 'critical')

  // Recovering above warn x 1.2 re-arms the crossing.
  assert.equal(call(3, 3000 + 60 * 60000), null)
  assert.equal(memory.armed, true)
  assert.equal(call(1.9, 3000 + 61 * 60000), 'warn')
})

test('a failed read never opens a panel', () => {
  const memory = { armed: true, shownTier: null, shownAt: 0, snoozed: false }
  assert.equal(evaluateAlert(normalize({ status: 'failed' }, CONFIG), memory, CONFIG, 0), null)
  assert.equal(memory.armed, true)
})
