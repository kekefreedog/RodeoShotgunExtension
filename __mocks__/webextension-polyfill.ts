import { fn } from '@wdio/browser-runner'

export default {
  runtime: {
    getURL: fn().mockImplementation((path: string) => `chrome-extension://fake/${path}`),
  },
  storage: {
    sync: {
      get:  fn().mockImplementation(async defaults => ({ ...defaults })),
      set:  fn().mockResolvedValue(undefined),
    },
    onChanged: {
      addListener: fn(),
    },
  },
}
