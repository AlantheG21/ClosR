import sql from './db.js'

const result = await sql`SELECT NOW()`
console.log('Connected! Server time:', result[0].now)
await sql.end()
