import { fn } from '@wdio/browser-runner'

export default {
  runtime: {
    getURL: fn().mockImplementation((path: string) => `chrome-extension://fake/${path}`),
  },
  storage: {
    local: {
      get: fn().mockResolvedValue({}),
      set: fn().mockResolvedValue(undefined),
      remove: fn().mockResolvedValue(undefined),
    },
    sync: {
      get:  fn().mockImplementation(async defaults => ({ ...defaults })),
      set:  fn().mockResolvedValue(undefined),
    },
    onChanged: {
      addListener: fn(),
      removeListener: fn(),
    },
  },
  tabs: {
    query: fn().mockResolvedValue([{ id: 1 }]),
    sendMessage: fn().mockResolvedValue({}),
    create: fn().mockResolvedValue({}),
  },
}
