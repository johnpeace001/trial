import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
      'virtual:pwa-register': path.resolve(__dirname, 'src/test/pwa-register-stub.ts'),
    },
  },
  test: {
    // Sign-up is invite-gated; tests supply a code so they exercise the real path.
    env: {
      VITE_INVITE_CODE: 'envite-test-code',
    },
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    testTimeout: 25000,
    hookTimeout: 25000,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
