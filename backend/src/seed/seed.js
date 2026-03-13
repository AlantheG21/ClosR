import sql from "../config/db.js";

async function seed() {
  try {

    console.log("Dropping old tables...");

    await sql`DROP TABLE IF EXISTS verification_codes CASCADE`;
    await sql`DROP TABLE IF EXISTS users CASCADE`;
    await sql`DROP TABLE IF EXISTS apartments CASCADE`;

    console.log("Creating tables...");

    await sql`
      CREATE TABLE IF NOT EXISTS apartments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        invite_code TEXT UNIQUE NOT NULL,
        units INTEGER,
        floors INTEGER,
        admin_name TEXT,
        created_at TIMESTAMP DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        verified BOOLEAN DEFAULT false,
        apartment_id UUID REFERENCES apartments(id),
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

// console.log("Seeding apartment...");

// await sql`
// INSERT INTO apartments (name, invite_code, units, floors, admin_name)
// VALUES ('Maplewood Apartments', 'MAPLE123', 142, 6, 'Maplewood Management')
// ON CONFLICT (invite_code) DO NOTHING
// `;

// console.log("Done.");
// process.exit();