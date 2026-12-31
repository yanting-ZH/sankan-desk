import { copyFile, writeFile } from 'node:fs/promises'
await copyFile('.checks/standalone/admin.html', 'dist/admin.html')
await writeFile('dist/.nojekyll', '')
