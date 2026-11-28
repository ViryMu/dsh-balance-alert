#!/usr/bin/env node
/**
 * Cut a release: bump the version, commit, tag, and repoint the marketplace
 * index at the commit that carries the code.
 *
 *   node scripts/release.mjs 1.1.0            # do it
 *   node scripts/release.mjs 1.1.0 --dry-run  # show the plan, change nothing
 *
 * The index must reference the commit that holds the plugin, not the commit
 * that holds the index, so this writes two commits: `release: vX` carries the
 * code and the version, and `chore: 发布 vX 到插件市场` carries the index entry
 * pointing back at the first one.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const version = args.find((item) => !item.startsWith('-'))

if (version === undefined) {
  console.error('用法: node scripts/release.mjs <version> [--dry-run]')
  process.exit(1)
}
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`版本号必须是 X.Y.Z，收到: ${version}`)
  process.exit(1)
}

const git = (...argv) => execFileSync('git', argv, { cwd: root, encoding: 'utf8' }).trim()
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const writeJson = (path, value) => writeFileSync(join(root, path), JSON.stringify(value, null, 2) + '\n', 'utf8')

const pkg = readJson('package.json')
const index = readJson('market/index.json')
const entry = index.plugins.find((plugin) => plugin.name === pkg.name)
if (entry === undefined) {
  console.error(`市场索引里没有 ${pkg.name} 这一条，先检查 market/index.json`)
  process.exit(1)
}
if (entry.versions.some((item) => item.version === version)) {
  console.error(`索引里已经存在 ${version}，换一个版本号`)
  process.exit(1)
}

const icon = readFileSync(join(root, 'icon.svg')).toString('base64')
const now = Math.floor(Date.now() / 1000)

if (dryRun) {
  console.log('[dry-run] 版本:', pkg.version, '->', version)
  console.log('[dry-run] 将提交:', git('status', '--porcelain').split('\n').filter(Boolean).length, '个变更')
  console.log('[dry-run] 索引将新增版本', version, '指向 npm 上的同名版本（发布前需先 npm publish）')
  console.log('[dry-run] 索引现有版本:', entry.versions.map((item) => item.version).join(', '))
  process.exit(0)
}

// 1. 版本号进 package.json，连同所有改动一起提交。
pkg.version = version
writeJson('package.json', pkg)
git('add', '-A')
git('commit', '-q', '-m', `release: v${version}`)
const codeCommit = git('rev-parse', 'HEAD')

// 2. 索引指向 npm 上的同名版本，再单独提交索引。
//    为什么用 npm 源：git 源要求每个使用者都能访问 GitHub，国内网络经常过不去；
//    npm 源走使用者配置的 registry，和装其他依赖是同一条路。
entry.icon = 'data:image/svg+xml;base64,' + icon
entry.versions.unshift({
  version,
  publishTimestamp: now,
  source: {
    type: 'npm',
  },
})
writeJson('market/index.json', index)
git('add', 'market/index.json')
git('commit', '-q', '-m', `chore: 发布 v${version} 到插件市场`)
git('tag', '-a', `v${version}`, '-m', `release: v${version}`)

console.log(`已提交 v${version}`)
console.log(`  代码提交  ${codeCommit.slice(0, 7)}`)
console.log(`  索引提交  ${git('rev-parse', '--short', 'HEAD')}`)
console.log('')
console.log('接下来的顺序很重要：')
console.log('  1) npm publish                     # 需要 2FA（浏览器授权）')
console.log(`  2) npm view ${pkg.name}@${version} version   # 确认已上线，应输出 ${version}`)
console.log('  3) git push --follow-tags')
console.log('')
console.log('新包名第一次发布会先出现 0.0.0-stage 占位版本，属正常现象。')
console.log('然后在 DSH 的「插件 → 发现」里刷新，卡片会显示「有新版本」，点更新即可。')
console.log('注意：jsDelivr 对 @main 有缓存，索引更新可能需要等一会儿才可见。')
