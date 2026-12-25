import { execFileSync } from 'node:child_process'
import process from 'node:process'

import { readBuildOutput } from '@cloudflare/build-output-utils'

import { LINK_CHECK_WORKER_OUTPUT } from '../cloudflare.config.ts'

const { workers } = await readBuildOutput(process.cwd())
const worker = workers[LINK_CHECK_WORKER_OUTPUT]
if (!worker) throw new Error('Link check Worker bundle is missing. Run pnpm build first.')

execFileSync(
  'cf',
  ['deploy', '--prebuilt', '--worker', worker.config.name, ...process.argv.slice(2)],
  { stdio: 'inherit' },
)
