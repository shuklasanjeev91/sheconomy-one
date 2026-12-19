import Module from 'node:module'
import path from 'node:path'

;(globalThis as { __DEV__?: boolean }).__DEV__ = true

class MockEventEmitter {
  addListener() {
    return { remove() {} }
  }
  removeAllListeners() {}
  emit() {}
}

;(globalThis as { expo?: Record<string, unknown> }).expo = {
  EventEmitter: MockEventEmitter,
  NativeModule: class {},
  SharedObject: class {},
  SharedRef: class {},
  modules: {},
}

// expo/src/winter/runtime.ts require('./ImportMetaRegistry') without an extension.
const winterRegistry = path.resolve('tests/mocks/ImportMetaRegistry.cjs')
type ResolveFilename = (
  request: string,
  parent: NodeModule | undefined,
  isMain: boolean,
  options: unknown,
) => string
const moduleWithResolve = Module as typeof Module & { _resolveFilename: ResolveFilename }
const originalResolve = moduleWithResolve._resolveFilename.bind(Module)
moduleWithResolve._resolveFilename = (request, parent, isMain, options) => {
  if (
    request === './ImportMetaRegistry' &&
    parent?.filename?.includes(`${path.sep}expo${path.sep}src${path.sep}winter${path.sep}`)
  ) {
    return winterRegistry
  }
  return originalResolve(request, parent, isMain, options)
}
