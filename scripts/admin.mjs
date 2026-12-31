import { build } from 'vite'
import { copyFile } from 'node:fs/promises'
await build({ build: { outDir: '.checks/standalone', rollupOptions: { input: 'admin.html' } } })
await copyFile('.checks/standalone/admin.html', '运营后台.html')
