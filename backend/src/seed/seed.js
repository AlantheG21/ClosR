import sql from "../config/db.js";

async function seed() {
  try {

    console.log("Dropping old tables...");

    // Drop in FK-safe order. apartments is intentionally excluded — existing
    // apartment data is preserved. communities and join_history are removed
    // as they belong to the old community-list model.
    await sql`DROP TABLE IF EXISTS posts CASCADE`;
    await sql`DROP TABLE IF EXISTS join_history CASCADE`;
    await sql`DROP TABLE IF EXISTS communities CASCADE`;
    await sql`DROP TABLE IF EXISTS verification_codes CASCADE`;
    await sql`DROP TABLE IF EXISTS users CASCADE`;

    console.log("Creating tables...");

    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id               UUID      PRIMARY KEY DEFAULT gen_random_uuid(),
        email            TEXT      UNIQUE NOT NULL,
        password         TEXT      NOT NULL,
        verified         BOOLEAN   DEFAULT false,
        role             TEXT      NOT NULL DEFAULT 'tenant',
        apartment_id     UUID      REFERENCES apartments(id),
        display_name     TEXT,
        apartment_number TEXT,
        residents_count  INTEGER,
        interests        TEXT,
        created_at       TIMESTAMP DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS verification_codes (
        email      TEXT      NOT NULL,
        code       TEXT      NOT NULL,
        expires_at TIMESTAMP NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS posts (
        id           UUID      PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id      UUID      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        apartment_id UUID      NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
        content      TEXT      NOT NULL,
        image_url    VARCHAR,
        is_notice    BOOLEAN   NOT NULL DEFAULT false,
        expires_at   TIMESTAMP,
        created_at   TIMESTAMP DEFAULT now()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_posts_apartment_created
      ON posts (apartment_id, created_at DESC)
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS likes (
        id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    UUID        NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
        post_id    UUID        NOT NULL REFERENCES posts(id)  ON DELETE CASCADE,
        created_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE (user_id, post_id)
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_likes_post_id
      ON likes (post_id)
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS replies (
        id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    UUID        NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
        post_id    UUID        NOT NULL REFERENCES posts(id)  ON DELETE CASCADE,
        content    TEXT        NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_replies_post_id
      ON replies (post_id)
    `;

    console.log("Tables created successfully");

  } catch (error) {
    console.error("Seeder error:", error);
  } finally {
    process.exit();
  }
}

seed();
