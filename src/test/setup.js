import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import toast from 'react-hot-toast'
import { afterEach, vi } from 'vitest'

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({
    on() {}, off() {}, connect() {}, disconnect() {},
    io: { on() {}, off() {} },
  })),
}))

window.matchMedia ??= (media) => ({
  media,
  matches: false,
  addEventListener() {},
  removeEventListener() {},
})

afterEach(() => {
  cleanup()
  toast.remove()
})
