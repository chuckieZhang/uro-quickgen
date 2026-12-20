import { defineConfig } from 'tsdown'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const flowStyle = createRequire(import.meta.url).resolve('@xyflow/react/dist/style.css')
const flowLicense = readFileSync(resolve(dirname(flowStyle), '../LICENSE'), 'utf8')

export default defineConfig([{
  entry: { 'host/index': 'src/host/index.ts' }, outDir: 'dist', format: 'esm',
  platform: 'node', target: 'node22', dts: false, sourcemap: true, clean: false,
  outputOptions: { entryFileNames: '[name].js' },
  deps: { alwaysBundle: ['@uro/studio-engine'], neverBundle: [/^@deepseek-ai\//, 'zod'] },
}, {
  entry: { client: 'src/client/index.tsx' }, outDir: 'dist', format: 'cjs',
  platform: 'browser', target: 'es2022', dts: false, sourcemap: true, clean: false,
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{"MODE":"production"}',
    __URO_STUDIO_QUICK__: JSON.stringify(process.env.URO_STUDIO_QUICK === '1'),
    __URO_FLOW_CSS__: JSON.stringify(readFileSync(flowStyle, 'utf8')) },
  inputOptions: { resolve: { mainFields: ['module', 'main'] } },
  deps: { alwaysBundle: () => true, neverBundle: ['react', 'react/jsx-runtime', 'react-dom'] },
  outputOptions: {
    entryFileNames: 'client.js',
    banner: `/*! React Flow / @xyflow/react 12.11.1\n${flowLicense}*/\nwindow.__ModuleLoader__.load({ id: "@uro/studio", factory: (require) => {`,
    footer: 'return module.exports; } });',
    intro: 'var module = { exports: {} }; var exports = module.exports;',
  },
}])
