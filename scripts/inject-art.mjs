#!/usr/bin/env node
/**
 * Inline the two warning illustrations into client.js as data URIs.
 *
 * Run after re-exporting assets/jar-warn.webp or assets/bowl-warn.webp:
 *
 *   node scripts/inject-art.mjs
 *
 * The client bundle is served as one file with no asset route, so the pictures
 * travel inside it. Each replacement targets the whole literal, prefix
 * included, so a second run cannot double the `data:` prefix; already-injected
 * bundles are left alone.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientPath = join(root, 'client.js')
const jobs = [
  { placeholder: 'PLACEHOLDER_ART', file: 'jar-warn.webp' },
  { placeholder: 'PLACEHOLDER_BOWL', file: 'bowl-warn.webp' },
]

let source = readFileSync(clientPath, 'utf8')
for (const job of jobs) {
  if (!source.includes(job.placeholder)) {
    console.log(`${job.file}: 已注入，跳过`)
    continue
  }
  const bytes = readFileSync(join(root, 'assets', job.file))
  source = source.replace(job.placeholder, bytes.toString('base64'))
  console.log(`${job.file}: ${bytes.length} 字节 -> ${bytes.toString('base64').length} 字符`)
}
writeFileSync(clientPath, source, 'utf8')
