/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Emits sw.js with the list of every built file, and a version that changes whenever any of them does. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const source = readFileSync('src/sw.js', 'utf8')
      const hash = createHash('sha256').update(source)
      const files = ['/']
      for (const [name, out] of Object.entries(bundle)) {
        hash.update(name).update(out.type === 'chunk' ? out.code : out.source)
        if (name !== 'index.html') files.push(`/${name}`)
      }
      for (const name of readdirSync('public').filter((f) => !f.startsWith('.'))) {
        hash.update(name).update(readFileSync(`public/${name}`))
        files.push(`/${name}`)
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source
          .replace('__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)))
          .replace('__FILES__', JSON.stringify(files)),
      })
    },
  }
}

export default defineConfig({ plugins: [react(), offline()] })
