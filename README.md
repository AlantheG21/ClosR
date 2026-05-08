# closR

A private, invite-only community platform for apartment residents. closR lets residents in the same building connect through a shared feed, real-time community chat, and direct messaging — all gated by apartment-specific invite codes.

---

## Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Setup Instructions](#setup-instructions)
- [Running the Application](#running-the-application)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Running Tests](#running-tests)
- [API Documentation](#api-documentation)
- [API Overview](#api-overview)
- [Notes for Reviewers](#notes-for-reviewers)

---

## Overview

closR is a full-stack mobile application with:

- **Invite-only onboarding** — residents join via an apartment-specific invite code
- **Community feed** — create posts (with optional image), react, and reply
- **Real-time community chat** — Socket.IO-powered messaging with emoji reactions
- **Notices** — admin-pinned announcements for the building
- **User profiles** — display name, apartment number, residents count, interests
- **Admin panel** — manage members and post notices
- **Auto-expiring posts** — posts expire via a Redis TTL subscriber

---

## Tech Stack

### Backend
| Layer | Technology |
|---|---|
| Runtime | Node.js (ES modules) |
| Framework | Express 5 |
| Database | PostgreSQL via Supabase |
| Auth | JWT + bcrypt |
| Real-time | Socket.IO 4 |
| Caching / TTL | Redis |
| File storage | Supabase Storage |
| Email | Nodemailer (Gmail SMTP) |
| File uploads | Multer |
| Testing | Jest + Supertest |

### Mobile
| Layer | Technology |
|---|---|
| Framework | React Native + Expo SDK 54 |
| Language | TypeScript |
| Routing | Expo Router (file-based) |
| Navigation | React Navigation (bottom tabs) |
| Real-time | Socket.IO client |
| Local storage | AsyncStorage |
| Testing | Jest (jest-expo preset) |
| Linting | ESLint (Expo config) |

---

## Project Structure

```
closR/
├── backend/
│   └── src/
│       ├── server.js          # Entry point — starts HTTP + Socket.IO server
│       ├── app.js             # Express app configuration
│       ├── config/            # DB, Redis, Socket.IO, Supabase, mail clients
│       ├── routes/            # authRoutes, posts, admin, validateInvite
│       ├── controllers/       # Route logic
│       ├── services/          # Email, post, redis expiry subscriber
│       ├── middleware/        # JWT auth, Multer upload
│       ├── migrations/        # Schema migration scripts
│       ├── seed/              # Database seed script
│       └── validators/
├── mobile/
│   ├── app/                   # Expo Router screens (file-based)
│   │   ├── index.tsx          # Invite code entry (first screen)
│   │   ├── (tabs)/            # Bottom-tab layout
│   │   ├── profile/[id].tsx   # Dynamic profile route
│   │   └── admin/             # Admin panel
│   ├── components/            # Reusable UI components
│   ├── frontend_fetch/        # Typed API client functions
│   ├── constants/             # API base URL, theme tokens
│   ├── hooks/                 # Custom React hooks
│   └── __tests__/
└── docker/                    # Reserved (not yet used)
```

---

## Setup Instructions

### Prerequisites

- Node.js 18+
- npm 9+
- A [Supabase](https://supabase.com) project (free tier works)
- A Redis instance (local or cloud — e.g. Redis Cloud free tier)
- A Gmail account with **2-Step Verification enabled** and an [App Password](https://myaccount.google.com/apppasswords) generated — the App Password is a **16-character code** (e.g. `abcd efgh ijkl mnop`) that you copy from Google and paste directly into `EMAIL_PASS`. Do **not** use your regular Gmail password.
- Expo CLI: `npm install -g expo-cli` (or use `npx expo`)
- For iOS testing: Xcode + iOS Simulator (macOS only)
- For Android testing: Android Studio + an emulator, or the Expo Go app on a physical device

### 1. Clone the repository

```bash
git clone https://github.com/shibbirTXST/4398_Group8.git closR
cd closR
```

### 2. Configure backend environment variables

Create `backend/.env`:

```env
PORT=3000
DATABASE_URL=<your-supabase-postgres-connection-string>
JWT_SECRET=<a-long-random-secret>
SUPABASE_URL=<your-supabase-project-url>
SUPABASE_SERVICE_KEY=<your-supabase-service-role-key>
EMAIL_USER=you@gmail.com          # your full Gmail address
EMAIL_PASS=abcdefghijklmnop       # 16-character App Password from Google (no spaces) — NOT your Gmail login password
REDIS_URL=<your-redis-connection-url>
```

> **Supabase values:** Go to your Supabase project → Settings → Database for `DATABASE_URL`, and Settings → API for `SUPABASE_URL` / `SUPABASE_SERVICE_KEY`.
>
> **Gmail App Password (step-by-step):**
> 1. Go to your Google Account → Security → 2-Step Verification (enable it if not already on).
> 2. Still in Security, scroll to **App passwords** (or visit [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)).
> 3. Create a new app password — name it anything (e.g. "closR").
> 4. Google shows a **16-character code**. Copy it (spaces don't matter — paste as-is or remove them).
> 5. Paste that code as `EMAIL_PASS`. Your normal Gmail password will **not** work here.

### 3. Configure mobile environment variables

Create `mobile/.env`:

```env
# Android emulator points to 10.0.2.2 for the host machine
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000

# iOS simulator / physical device on the same network — use your machine's LAN IP instead
# EXPO_PUBLIC_API_URL=http://192.168.x.x:3000
```

### 4. Install dependencies

```bash
# Backend
cd backend && npm install

# Mobile
cd ../mobile && npm install
```

---

## Database Setup

Run migrations against your Supabase database in order:

```bash
cd backend

# 1. Seed base tables (users, posts, likes, replies, communities)
node src/seed/seed.js

# 2. Add profile fields (display_name, apartment_number, etc.)
node src/migrations/add_profile_fields.js

# 3. Add notice support to posts
node src/migrations/add_notice_to_posts.js

# 4. Add message reactions table
node src/migrations/add_message_reactions.js
```

> **Warning:** `seed.js` drops and recreates core tables. Only run it on a fresh database.

---

## Running the Application

### Start the backend

```bash
cd backend

# Development (auto-restarts on file changes)
npm run dev

```

The server starts on `http://localhost:3000` by default.

### Start the mobile app

```bash
cd mobile
npm start
```

This opens the Expo dev server. From there:

| Command | Target |
|---|---|
| Press `a` | Android emulator |
| Press `i` | iOS simulator (macOS only) |
| Press `w` | Web browser |
| Scan QR code | Physical device via Expo Go |

> **`npm start` not working?** If you hit tunnel errors, firewall issues, or the QR code won't load, use LAN mode instead — it skips the Expo tunnel entirely and connects directly over your local network:
>
> ```bash
> npx expo start --lan
> ```
>

---

## Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Description |
|---|---|
| `PORT` | HTTP server port (default `3000`) |
| `DATABASE_URL` | PostgreSQL connection string (Supabase) |
| `JWT_SECRET` | Secret key for signing JWTs |
| `SUPABASE_URL` | Supabase project API URL |
| `SUPABASE_SERVICE_KEY` | Supabase service-role key (bypasses RLS) |
| `EMAIL_USER` | Your full Gmail address (e.g. `you@gmail.com`) |
| `EMAIL_PASS` | 16-character Gmail App Password — **not** your normal Gmail password. Generate one at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) |
| `REDIS_URL` | Redis connection URL for post TTL tracking |

### Mobile (`mobile/.env`)

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_API_URL` | Base URL of the backend API |

---

## Running Tests

### Backend tests

```bash
cd backend
npm test                          # Run all test suites
npm run test:auth                 # Auth endpoints
npm run test:reset-password       # Invite + password reset
npm run test:community            # Community features
npm run test:chat                 # Real-time chat
npm run test:UserProfile          # User profile
npm run test:admin_role_backend   # Admin login + functions
npm run test:admin_role_frontend  # Admin UI
npm run test:nirajan              # All Nirajan suites
npm run test:alan                 # All Alan suites (posts)
```

### Mobile tests

```bash
cd mobile
npm test
```

---

## API Documentation

The backend uses [JSDoc](https://jsdoc.app/) to generate browsable HTML docs from annotated source in [backend/docs/api.js](backend/docs/api.js).

### Generate the docs

```bash
cd backend
npm run docs
```

This writes the generated site to `backend/docs/generated/`.

### View the docs

Open `backend/docs/generated/index.html` in your browser. From the project root:

```bash
# macOS
open backend/docs/generated/index.html


# Windows
start backend/docs/generated/index.html
```

> Re-run `npm run docs` whenever you update the JSDoc comments in `backend/docs/api.js` to refresh the generated output.

---

## API Overview

### Authentication (`/api/auth`)

| Method | Endpoint | Description |
|---|---|---|
| POST | `/register` | Initiate registration, sends email verification code |
| POST | `/verify` | Verify code and create account |
| POST | `/login` | Login, returns JWT |
| POST | `/logout` | Logout |
| GET | `/me` | Get current user profile |
| PATCH | `/profile` | Update profile |
| DELETE | `/me` | Delete account |
| GET | `/users/:userId` | Get another user's profile |
| POST | `/forgot-password` | Request password reset email |
| POST | `/reset-password` | Reset password with token |

### Posts (`/posts`)

| Method | Endpoint | Description |
|---|---|---|
| POST | `/` | Create post (supports image upload) |
| GET | `/` | List posts for the community |

### Admin (`/admin`)

| Method | Endpoint | Description |
|---|---|---|
| GET | `/members` | List apartment members (admin only) |

### Invite validation

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/validate-invite` | Validate an apartment invite code |

### Real-time events (Socket.IO)

| Event | Direction | Description |
|---|---|---|
| `sendMessage` | client → server | Send a chat message |
| `receiveMessage` | server → client | Broadcast new message |
| `reactToMessage` | client → server | Add or update emoji reaction |
| `messageReaction` | server → client | Broadcast reaction update |

---

## Notes for Reviewers

### Demo credentials / invite codes

To test the app end-to-end you need a valid invite code tied to an apartment in the database. After seeding, check the `apartments` table in Supabase for existing `invite_code` values, or insert a row manually:

```sql
INSERT INTO apartments (name, invite_code) VALUES ('Test Building', 'DEMO1234');
```

Then register a new account using that invite code. Email verification is required during registration.

### Email verification

Registration requires working email configuration. For local testing without a real Gmail setup you can either:

1. Temporarily bypass email by manually inserting a row into the `verification_codes` table in Supabase.
2. Use a service like [Mailtrap](https://mailtrap.io) and swap `EMAIL_USER` / `EMAIL_PASS` for Mailtrap SMTP credentials.

### Redis requirement

The backend starts without Redis but post-expiry functionality will not work. A free [Redis Cloud](https://redis.io/try-free/) instance is sufficient — set `REDIS_URL` to the connection string it provides.

### Android vs iOS API URL

- **Android emulator** — use `http://10.0.2.2:3000` (maps to the host machine's `localhost`)
- **iOS simulator or physical device on the same Wi-Fi** — use your machine's LAN IP, e.g. `http://192.168.1.5:3000`

### Known limitations

- The `docker/` directory is reserved but no Docker setup exists yet. The app must be run locally as described above.
- The Android package name is currently `com.anonymous.mobile` (Expo default). This is fine for development builds but should be changed before publishing.
