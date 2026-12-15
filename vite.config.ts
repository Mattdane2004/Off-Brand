import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The logo data is bundled on purpose, so the game works without extra requests.
  build: { chunkSizeWarningLimit: 800 },
})
