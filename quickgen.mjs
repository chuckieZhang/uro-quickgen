import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const home = path.resolve(process.env.URO_QUICKGEN_HOME || path.join(os.homedir(), '.uro-quickgen'))
const profile = path.join(home, 'profiles', 'quickgen')
const keys = path.join(home, 'onesyn.json')
const studio = path.join(root, 'packages', 'uro-studio')
const engine = path.join(root, 'packages', 'uro-studio-engine')
const release = '20261220-quickgen-queue-r9'
const cli = path.join(profile, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
function link(from, dest) {
  const real = fs.realpathSync(from)
  if (fs.lstatSync(dest, { throwIfNoEntry: false })) {
    if (fs.realpathSync(dest) !== real) throw Error('依赖已指向其他目录，请使用干净的解压目录和独立 URO_QUICKGEN_HOME：' + dest)
    return
  }
  fs.symlinkSync(real, dest, process.platform === 'win32' ? 'junction' : 'dir')
}
function setup(uro) {
  if (!uro) throw Error('用法：node quickgen.mjs setup <已安装依赖的 URO 根目录>')
  const base = path.resolve(uro, 'profiles/urown-studio/node_modules')
  const version = '0.2.2-rc.5'
  for (const name of ['dsh', 'dsh-base', 'dsh-web-app', 'dsh-agent-preset']) {
    if (read(path.join(base, '@deepseek-ai', name, 'package.json')).version !== version) throw Error('需要 DSH ' + version + '：' + name)
  }
  for (const name of ['@urown/dsh-platform', '@uro/dsh-onesyn-theme', '@uro/studio']) {
    fs.accessSync(path.join(base, name, 'package.json'))
  }
  for (const folder of [studio, engine]) link(path.resolve(uro, 'packages', path.basename(folder), 'node_modules'), path.join(folder, 'node_modules'))
  const marker = path.join(profile, '.quickgen-managed')
  if (fs.existsSync(profile) && !fs.existsSync(marker)) throw Error('拒绝覆盖已有 profile：' + profile)
  fs.mkdirSync(profile, { recursive: true, mode: 0o700 })
  fs.writeFileSync(marker, release + '\n')
  link(base, path.join(profile, 'node_modules'))
  const bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@urown/dsh-platform', '@uro/dsh-onesyn-theme', '@uro/studio']
  const dependencies = Object.fromEntries([...bundles, '@deepseek-ai/dsh', '@uro/astra-model', '@uro/studio-engine'].map(name =>
    [name, name.startsWith('@deepseek-ai/') ? version : 'workspace:*']))
  write(path.join(profile, 'package.json'), { name: 'urown-quick-generation-profile', private: true, dependencies, dsh: { profile: { bundles, patchReload: 'live' } } })
  write(path.join(profile, 'cordis.yml'), [])
  write(path.join(profile, 'cordis.patch.yml'), [
    { id: 'uro-studio', disabled: true },
    { insert: [{ id: 'quickgen-studio', name: pathToFileURL(path.join(studio, 'entry.mjs')).href, config: { oneSynKeyFile: keys } }] },
    { id: 'agent-preset-registry', config: { default: 'urown' } },
    { insert: [{ id: 'preset-urown', name: '@deepseek-ai/dsh-agent-preset', config: {
      id: 'urown', name: 'Studio', description: 'Studio direct generation', order: 1,
      plugins: [{ id: 'urown-session', name: '@urown/dsh-platform/session' }],
    } }] },
  ])
  if (!fs.existsSync(keys)) fs.writeFileSync(keys, fs.readFileSync(path.join(root, 'onesyn.example.json')), { mode: 0o600, flag: 'wx' })
  console.log('已关联 URO。请在本机填写 OneSyn 密钥：' + keys)
}
function node(args, cwd = root, env = process.env) {
  const child = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit' })
  if (child.error) throw child.error
  if (child.status !== 0) process.exit(child.status || 1)
}
async function build() {
  const tsc = path.join(studio, 'node_modules/typescript/bin/tsc')
  node([tsc, '-p', engine])
  const paths = Object.fromEntries(Object.entries(read(path.join(engine, 'package.json')).exports).map(([name, dest]) =>
    ['@uro/studio-engine/' + name.slice(2), [path.resolve(engine, dest.replace(/\.js$/, '.d.ts'))]]))
  for (const file of ['tsconfig.json', 'tsconfig.host.json']) {
    const config = path.join(studio, '.quickgen-' + file)
    write(config, { extends: './' + file, compilerOptions: { noEmit: true, paths } })
    node([tsc, '-p', config])
  }
  process.chdir(studio)
  process.env.URO_STUDIO_QUICK = '1'
  const { build } = await import(pathToFileURL(path.join(studio, 'node_modules/tsdown/dist/index.mjs')))
  const configs = (await import(pathToFileURL(path.join(studio, 'tsdown.config.ts')))).default
  const alias = Object.fromEntries(Object.entries(paths).map(([key, [file]]) => [key, file.replace(/\.d\.ts$/, '.js')]))
  for (const c of configs) {
    c.inputOptions ??= {}
    c.inputOptions.resolve ??= {}
    c.inputOptions.resolve.alias = alias
    if (c.platform === 'node') c.entry = Object.fromEntries(['host','shared'].flatMap(folder =>
      fs.readdirSync('src/' + folder).filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts')).map(f => [folder + '/' + f.slice(0,-3), 'src/' + folder + '/' + f])))
    await build({ ...c, sourcemap: false, config: false, logLevel: 'error' })
  }
  console.log('构建完成：' + release)
}
async function start() {
  const port = Number(process.env.URO_QUICKGEN_PORT || '3169')
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('端口应为 1024 到 65535')
  for (const file of [cli, path.join(studio, 'dist/host/index.js'), path.join(studio, 'dist/client.js')]) fs.accessSync(file)
  let config
  try { config = read(keys) } catch { throw Error('请检查 JSON 文件：' + keys) }
  if (![config?.s1, config?.s2].some(value => typeof value === 'string' && /^[\x21-\x7e]{8,2048}$/.test(value))) throw Error('请填写至少一个有效密钥：' + keys)
  await new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject).listen(port, '127.0.0.1', () => server.close(resolve))
  })
  const env = { ...process.env, DSH_HOME: home, URO_HOME: home, UROWN_HOME: home, ONESYN_RELEASE_VERSION: release, BUILD_VERSION: release, URO_FEATURE_BASELINE: '20261216-clay-editor-r1' }
  for (const key of ['URO_STUDIO_HUB_KEY', 'URO_STUDIO_HUB_URL', 'URO_MODEL_KEY', 'URO_ARK_KEY', 'URO_SOURCE_COMMIT']) delete env[key]
  node([cli, '--profile', 'quickgen', '--no-open', '--port', String(port)], home, env)
}
try {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('请使用 Node.js 24')
  switch (process.argv[2]) {
    case 'setup': setup(process.argv[3]); break
    case 'build': await build(); break
    case 'test': node(['--test', 'tests/*.test.mjs'], studio); break
    case 'start': await start(); break
    default: throw Error('node quickgen.mjs setup <URO 根目录> | build | test | start')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
