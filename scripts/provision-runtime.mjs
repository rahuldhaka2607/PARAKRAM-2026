import pg from 'pg'

// Opt-in only on isolated RoadWatch databases. The runtime login never owns
// the database, schema or migration ledger.
export async function provisionRuntime(ownerUrl, appUrl) {
  const owner = new URL(ownerUrl)
  const app = new URL(appUrl)
  const role = app.username
  if (
    owner.host !== app.host ||
    owner.pathname !== app.pathname ||
    !/^rw_(stage|live|demo)_[a-f0-9]{16}$/.test(role) ||
    !/^[a-f0-9]{64}$/.test(app.password) ||
    owner.username === role
  )
    throw Error('Invalid runtime account settings')
  const client = new pg.Client({ connectionString: ownerUrl, connectionTimeoutMillis: 15000 })
  await client.connect()
  try {
    await client.query('BEGIN')
    const existing = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])
    if (!existing.rowCount) {
      // Bind the password separately from the query text. Never log the result.
      const { rows } = await client.query(
        "SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', $1::text, $2::text) AS ddl",
        [role, app.password],
      )
      await client.query(rows[0].ddl)
    }
    const tables = await client.query(
      "SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user AND tablename <> '_prisma_migrations'",
    )
    if (!tables.rowCount) throw Error('Application tables missing')
    await client.query('GRANT USAGE ON SCHEMA public TO ' + role)
    const list = tables.rows.map((row) => 'public.' + row.name).join(', ')
    await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ' + list + ' TO ' + role)
    await client.query('COMMIT')
  } catch {
    await client.query('ROLLBACK')
    throw Error('Runtime role setup failed')
  } finally {
    await client.end()
  }
  const appClient = new pg.Client({ connectionString: appUrl, connectionTimeoutMillis: 15000 })
  await appClient.connect()
  try {
    const { rows } = await appClient.query(`
      SELECT current_user AS role, has_schema_privilege('public','CREATE') AS ddl,
        has_table_privilege('public._prisma_migrations','UPDATE') AS migration_write
    `)
    if (rows[0].role !== role || rows[0].ddl || rows[0].migration_write)
      throw Error('Unexpected privileges')
  } finally {
    await appClient.end()
  }
  console.log('Restricted runtime login verified')
}
