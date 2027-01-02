import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const [{ output }] = await build({
  configFile: 'vite.client.config.ts',
  logLevel: 'warn',
  build: { write: false },
})

// Two builds may run this at once while another process reads the file.
const draft = `dist/docs.${process.pid}.js`
mkdirSync('dist', { recursive: true })
writeFileSync(draft, output[0].code)
renameSync(draft, 'dist/docs.js')
