import { config as baseConfig } from './wdio.conf.js'

export const config: WebdriverIO.Config = {
  ...baseConfig,
  specs: ['./e2e/**/*.e2e.ts'],
  capabilities: [{
    browserName: 'chrome',
    'goog:chromeOptions': {
      args: ['--headless=new', '--enable-unsafe-extension-debugging', '--remote-debugging-pipe']
    }
  }, {
    browserName: 'firefox',
    'moz:firefoxOptions': {
      args: ['-headless']
    }
  }]
}
