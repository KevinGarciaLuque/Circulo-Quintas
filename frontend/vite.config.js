import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Las salas de ensayo las atiende el servidor (npm run server)
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
