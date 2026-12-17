import type { ByteBreezeBridge } from '../shared/bridge'

declare global {
  interface Window {
    bytebreeze: ByteBreezeBridge
  }
}

export {}
