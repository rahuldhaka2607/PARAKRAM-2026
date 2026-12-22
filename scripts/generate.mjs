import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
// Client generation runs on the bundled schema WASM. Scope the override to
// generate only to avoid an unnecessary native engine download on clean installs.
execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'generate'], {
  cwd: 'apps/api',
  stdio: 'inherit',
  env: {
    ...process.env,
    PRISMA_SCHEMA_ENGINE_BINARY: resolve('node_modules/prisma/build/schema_engine_bg.wasm'),
  },
})
