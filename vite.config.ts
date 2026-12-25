import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // tlock-js가 BigInt를 쓰므로 es2020 이상이어야 한다 (tlock-js README).
  // games/index.html은 미니게임 시험장(/games/). 실제 편지 화면과 상관없다.
  build: { target: 'es2020', rolldownOptions: { input: { main: 'index.html', games: 'games/index.html' } } },
  test: { include: ['src/**/*.test.ts'] },
})
