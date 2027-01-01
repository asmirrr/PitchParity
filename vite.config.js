import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fixtures from './api/fixtures.js'
import season from './api/season.js'

function routes(server) {
  server.middlewares.use('/api/fixtures', fixtures)
  server.middlewares.use('/api/season', season)
}
export default defineConfig({
  plugins: [react(), { name: 'match-data', configureServer: routes, configurePreviewServer: routes }],
})
