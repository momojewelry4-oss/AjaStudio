import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    rollupOptions: {
      input: {
        tienda: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
        pedido: fileURLToPath(new URL('./pedido.html', import.meta.url)),
        breb: fileURLToPath(new URL('./breb.html', import.meta.url)),
        cuenta: fileURLToPath(new URL('./mi-pedido.html', import.meta.url)),
        pago: fileURLToPath(new URL('./pago.html', import.meta.url))
      }
    }
  }
})
