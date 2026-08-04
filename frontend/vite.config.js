import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // Göreli yollar: sayfa ister kök adreste (site.com/) ister alt bir yolda
  // (site.com/~kullanici/) servis edilsin, CSS/JS dosyaları doğru bulunur.
  base: './',
  plugins: [react()],
  server: {
    host: true,
    port: 5173
  }
})
