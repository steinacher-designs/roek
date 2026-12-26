import { defineConfig } from 'vitest/config'
export default defineConfig({ define: { __APP_VERSION__: '"0.0.0"', __OCR_CACHE__: '"ocr"' }, test: { environment: 'jsdom', setupFiles: ['tests/setup.ts'], testTimeout: 30000, include: ['tests/**/*.test.ts'] } })
