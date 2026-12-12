import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const inlineCSS = () => ({
  name: 'inline-css',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (!ctx.bundle) return html
      let cleanHtml = html
      for (const [fileName, asset] of Object.entries(ctx.bundle)) {
        if (fileName.endsWith('.css')) {
          const cssContent = asset.source
          const styleTag = `<style>${cssContent}</style>`
          // Remove the stylesheet link tag from the html
          cleanHtml = cleanHtml.replace(new RegExp(`<link[^>]*href=["'](?:[^"']*/)?${fileName.replace(/\./g, '\\.')}["'][^>]*>`, 'g'), '')
          // Insert CSS as an inline style tag in head
          cleanHtml = cleanHtml.replace('</head>', `${styleTag}</head>`)
        }
      }
      return cleanHtml
    }
  }
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    base: env.VITE_BASE_URL || '/',
    define: {
      'import.meta.env.VITE_APP_BUILD_TIME': JSON.stringify(new Date().toISOString()),
    },
    plugins: [
      react(),
      tailwindcss(),
      inlineCSS(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['favicon.ico', 'robots.txt', 'apple-touch-icon.png'],
        manifest: {
          name: 'Jayam Project Management',
          short_name: 'Jayam PM',
          description: 'Employee Management & Offline Attendance System',
          theme_color: '#0f172a',
          background_color: '#ffffff',
          display: 'standalone',
          orientation: 'portrait',
          start_url: env.VITE_BASE_URL || '/projectManagement/',
          icons: [
            {
              src: `${env.VITE_BASE_URL || '/projectManagement/'}favicon.png`,
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: `${env.VITE_BASE_URL || '/projectManagement/'}favicon.png`,
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: `${env.VITE_BASE_URL || '/projectManagement/'}favicon.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ]
        },
        workbox: {
          importScripts: ['sw-push.js'],
          globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }
              }
            }
          ]
        }
      })
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('scheduler') || id.includes('react-router') || id.includes('react-router-dom')) {
                return 'vendor-react';
              }
              if (id.includes('redux') || id.includes('react-redux') || id.includes('@reduxjs')) {
                return 'vendor-redux';
              }
              if (id.includes('axios')) {
                return 'vendor-axios';
              }
              return 'vendor-others';
            }
          }
        }
      }
    }
  }
})
