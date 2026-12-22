import { defineConfig } from 'vitest/config'

/** Tests that need a browser and the built app: `npm run build && npm run test:browser`. */
export default defineConfig({ test: { include: ['packages/web/browser-test/*.ts'], testTimeout: 20000, hookTimeout: 20000 } })
