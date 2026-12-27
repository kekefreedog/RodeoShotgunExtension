import { config as baseConfig } from './wdio.conf.js'

export const config: WebdriverIO.Config = {
  ...baseConfig,
  specs: ['./src/popup/*.test.tsx', './src/content-script/features/*.test.ts'],
  runner: ['browser', {
    headless: !process.env.DEBUG,
    // Both suites share Vite's cache even when their workers start in parallel.
    viteConfig: {
      optimizeDeps: { include: ['@testing-library/react', 'toastify-js'] }
    }
  }],
  capabilities: [{
    browserName: 'chrome'
  }, {
    browserName: 'firefox'
  }]
}
