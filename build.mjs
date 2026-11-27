import { readFile } from 'node:fs/promises'

// The SDK package declares no `sideEffects`, so esbuild keeps every module the root entry re-exports (bookmarks, paths,
// plugin schemas, ~11 KB) and every interop contract it defines (~6 KB) although Weather uses three of them. Its modules
// have no side effects a plugin bundle relies on: `contract()` only fills a registry this bundle never reads.
const sdk = /[\\/]@valley[\\/]plugin-sdk[\\/]/
const sdkPure = {
  name: 'sdk-pure',
  setup(build) {
    build.onResolve({ filter: /.*/ }, async args => {
      if (args.pluginData || !(args.path.startsWith('@valley/plugin-sdk') || sdk.test(args.importer))) return undefined
      const resolved = await build.resolve(args.path, { kind: args.kind, importer: args.importer, resolveDir: args.resolveDir, pluginData: true })
      return resolved.errors.length ? resolved : { ...resolved, sideEffects: false }
    })
    build.onLoad({ filter: /[\\/]@valley[\\/]plugin-sdk[\\/]dist[\\/].*\.js$/ }, async args => ({
      contents: (await readFile(args.path, 'utf8')).replace(/= contract\(/g, '= /* @__PURE__ */ contract('),
      loader: 'js'
    }))
  }
}

export default function () {
  return { loader: { '.css': 'text' }, plugins: [sdkPure], backendOptions: { plugins: [sdkPure] } }
}
