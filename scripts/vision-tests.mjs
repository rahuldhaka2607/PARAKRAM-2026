import { execFileSync } from 'node:child_process'
import { python } from './venv.mjs'
execFileSync(python, ['-m', 'unittest', 'discover'], { cwd: 'services/vision', stdio: 'inherit' })
