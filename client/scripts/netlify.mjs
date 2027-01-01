import { writeFile } from 'node:fs/promises'
import { env } from 'node:process'

// The build target is public. The browser always uses its own /api path.
const target = env.VITE_API_URL
if (!/^https:\/\/[a-z0-9][a-z0-9-]*\.onrender\.com$/.test(target)) {
  throw new Error('Set VITE_API_URL to the exact Render HTTPS origin without a trailing slash.')
}
await writeFile(new URL('../dist/_redirects', import.meta.url), [
  '/api ' + target + '/api 200!',
  '/api/* ' + target + '/api/:splat 200!',
  '/* /index.html 200',
  '',
].join('\n'))
