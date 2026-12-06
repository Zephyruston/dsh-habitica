import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type TsdownPlugin } from 'tsdown'

const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
  name: string
  version: string
  description: string
  license: string
  peerDependencies?: Record<string, string>
}

function artifactBanner(): string {
  const built = new Date().toISOString()
  return `/**\n * ${pkg.name} v${pkg.version}\n * ${pkg.description}\n * @license ${pkg.license}\n * @built ${built}\n */\n`
}

const productionDeps = new Set(Object.keys(pkg.peerDependencies ?? {}))
const escapeSpecifier = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const productionPatterns = [...productionDeps].map(name => new RegExp(`^${escapeSpecifier(name)}(/|$)`))
const isProductionDependency = (specifier: string): boolean =>
  productionPatterns.some(pattern => pattern.test(specifier))

const CLIENT_PLATFORM_MODULES = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']
const isPlatformModule = (specifier: string): boolean => CLIENT_PLATFORM_MODULES.includes(specifier)

const WATCH = process.env.DSH_PLUGIN_WATCH === '1'

const collectGarbage = (): void => {
  const maybeGc = globalThis as typeof globalThis & { gc?: () => void }
  maybeGc.gc?.()
}

function clientBundlePurity(): TsdownPlugin {
  return {
    name: 'dsh-client-bundle-purity',
    resolveId: {
      handler(specifier) {
        if (!specifier.startsWith('@deepseek-ai/')) return undefined
        throw new Error(
          `${pkg.name}: the client bundle must not import "${specifier}". `
          + 'The browser half collaborates with the host through cordis services and duck-typed faces, '
          + 'never through cross-package value imports. If a type-only import leaked here, mark it `import type`.',
        )
      },
    },
  }
}

const hostConfig = defineConfig({
  entry: { index: 'src/host/index.ts' },
  outDir: 'lib',
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  dts: WATCH ? false : { sourcemap: false },
  deps: { neverBundle: isProductionDependency },
  outExtensions: () => ({ js: '.js', dts: '.d.ts' }),
  banner: artifactBanner(),
  minify: false,
  sourcemap: !WATCH,
  clean: !WATCH,
})

const clientConfig = defineConfig({
  entry: { client: 'src/client/index.ts' },
  outDir: 'lib',
  format: 'cjs',
  platform: 'neutral',
  target: 'es2022',
  dts: false,
  deps: { neverBundle: isPlatformModule },
  plugins: [clientBundlePurity()],
  outputOptions: {
    entryFileNames: 'client.js',
    banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => {`,
    intro: 'var module = { exports: {} }; var exports = module.exports;',
    footer: 'return module.exports; } });',
  },
  minify: !WATCH,
  sourcemap: !WATCH,
  clean: false,
})

export default defineConfig([
  { ...hostConfig, ...(WATCH ? { onSuccess: collectGarbage } : {}) },
  { ...clientConfig, ...(WATCH ? { onSuccess: collectGarbage } : {}) },
])
