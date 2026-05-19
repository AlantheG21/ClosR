import sql from "../config/db.js";

async function migrate() {
  try {
    console.log("Adding profile fields to users table...");

    await sql`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS display_name    TEXT,
        ADD COLUMN IF NOT EXISTS apartment_number TEXT,
        ADD COLUMN IF NOT EXISTS residents_count  INTEGER,
        ADD COLUMN IF NOT EXISTS interests        TEXT
    `;

    console.log("Migration complete.");
  } catch (error) {
    console.error("Migration error:", error);
  } finally {
    process.exit();
  }
}

migrate();
