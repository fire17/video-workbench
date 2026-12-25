// Build the allowlisted 3.1 browser tree in a new directory. No network needed.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.argv.length !== 3) throw Error('Usage: node docs/web-3.1/restore.mjs ../genie31')
const root = fileURLToPath(new URL('../../', import.meta.url))
const target = resolve(process.argv[2])
const web = join(target, 'web')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const patch = read('restore.patch')
if (hash(patch) !== '228a33677e370be37b61c2d16f02a7664529968db321c842738cce6d0f637c4a')
  throw Error('Unexpected patch contents')
const entries = new Map()
for (const line of read('files.sha256').trimEnd().split('\n')) {
  const match = /^([a-f0-9]{64})  ((?:public\/|tools\/)[\w.\/-]+|studio\.html|worker\/voice\.mjs)$/.exec(line)
  if (!match || match[2].split('/').some(s => !s || s.startsWith('.')) || entries.has(match[2]))
    throw Error('Invalid path or duplicate in manifest')
  entries.set(match[2], match[1])
}
if (entries.size !== 489) throw Error('Incomplete manifest')
mkdirSync(target) // Refuse to overwrite existing output.
for (const name of entries.keys()) {
  const dest = join(web, name)
  mkdirSync(dirname(dest), { recursive: true })
  const data = readFileSync(join(root, 'web', name))
  const text = /\.(js|mjs|cjs|py|html|json|css|txt|md|svg|webmanifest)$/.test(name)
  writeFileSync(dest, text && hash(data) !== entries.get(name) ? data.toString('utf8').replaceAll('\r\n', '\n') : data)
}
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
env.GIT_CEILING_DIRECTORIES = target
const result = spawnSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: web, env, input: patch })
if (result.error || result.status !== 0) throw result.error || Error(result.stderr.toString())
for (const [name, expected] of entries) {
  if (hash(readFileSync(join(web, name))) !== expected)
    throw Error('Verification failed for ' + name + '. Use a clean copy of this release with LF line endings.')
}
mkdirSync(join(target, 'scripts'))
copyFileSync(join(root, 'scripts/serve.mjs'), join(target, 'scripts/serve.mjs'))
console.log('Genie Live 3.1 verified (' + entries.size + ' files). Start with Node 24:')
console.log('node ' + JSON.stringify(join(target, 'scripts/serve.mjs')))
