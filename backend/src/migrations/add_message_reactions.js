import sql from "../config/db.js";

async function migrate() {
  try {
    console.log("Creating message_reactions table...");
    await sql`
      CREATE TABLE IF NOT EXISTS message_reactions (
        id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        message_id UUID        NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
        user_id    UUID        NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
        emoji      TEXT        NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE (user_id, message_id)
      )
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_message_reactions_message_id
      ON message_reactions (message_id)
    `;
    console.log("Migration complete.");
  } catch (error) {
    console.error("Migration error:", error);
  } finally {
    process.exit();
  }
}

migrate();
