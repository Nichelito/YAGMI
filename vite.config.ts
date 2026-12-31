import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base: the same build works on GitHub Pages, at a domain root and inside a desktop app.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], maximumFileSizeToCacheInBytes: 3e6 },
      manifest: {
        name: 'YAGMI', short_name: 'YAGMI',
        description: 'Habits and tasks that pay you back in progress.',
        start_url: './', scope: './', display: 'standalone',
        background_color: '#15173a', theme_color: '#15173a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
})
