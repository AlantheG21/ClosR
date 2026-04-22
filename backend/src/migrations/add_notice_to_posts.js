import sql from "../config/db.js";

async function migrate() {
  try {
    console.log("Adding is_notice column to posts table...");

    await sql`
      ALTER TABLE posts
        ADD COLUMN IF NOT EXISTS is_notice BOOLEAN NOT NULL DEFAULT false
    `;

    console.log("Migration complete.");
  } catch (error) {
    console.error("Migration error:", error);
  } finally {
    process.exit();
  }
}

migrate();
