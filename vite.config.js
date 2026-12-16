import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    base: '/my-card-ar/',
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
})
