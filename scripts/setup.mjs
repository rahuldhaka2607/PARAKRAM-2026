import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { python } from './venv.mjs'

if (!existsSync(python))
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-m', 'venv', '.venv'], {
    stdio: 'inherit',
  })
execFileSync(python, ['-m', 'pip', 'install', '-r', 'services/vision/requirements.txt'], {
  stdio: 'inherit',
})
execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'generate'], { stdio: 'inherit' })
execFileSync(
  process.execPath,
  [process.env.npm_execpath, 'run', 'build', '-w', '@roadwatch/contracts'],
  { stdio: 'inherit' },
)
