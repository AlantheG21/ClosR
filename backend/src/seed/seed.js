import sql from "../config/db.js";

async function seed() {
  try {

    console.log("Creating tables...");

    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        verified BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS verification_codes (
        email TEXT NOT NULL,
        code TEXT NOT NULL,
        expires_at TIMESTAMP NOT NULL
      )
    `;

    console.log("Tables created successfully");

  } catch (error) {
    console.error("Seeder error:", error);
  } finally {
    process.exit();
  }
}

seed();