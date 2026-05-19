# ClosR

A private community platform for apartment residents. ClosR lets verified tenants share time-limited posts, chat with neighbors in real time, and receive admin notices — all scoped to their building.

## Features

- **Invite-only access** — residents join via an admin-issued lock code, keeping each community private
- **Expiring posts** — posts self-destruct after 1h, 6h, 24h, or 48h; Redis TTL + Socket.io push the removal live to all clients
- **Real-time feed** — likes, replies, and new posts appear instantly across all connected devices via WebSocket rooms scoped per apartment
- **Community chat** — persistent group chat with message history, bubble grouping, and emoji reactions (double-tap to react)
- **Notices** — admin-only announcements pinned to a dedicated tab
- **Profile system** — display name, public profile pages, and initials-based avatars
- **Admin panel** — admins can view and remove members from their apartment
- **Email verification & password reset** — registration requires a verification code; forgotten passwords use a secure email reset flow

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile | React Native, Expo (SDK 54), TypeScript, expo-router |
| Real-time | Socket.io (client + server) |
| Animations | React Native Reanimated, expo-haptics |
| Backend | Node.js, Express 5 |
| Auth | JWT, bcrypt |
| Database | PostgreSQL (via `postgres`) |
| Caching / TTL | Redis |
| File Storage | Supabase Storage |
| Email | Nodemailer |
| Testing | Jest, Supertest (backend), jest-expo + React Native Testing Library (mobile) |

## Project Structure

```
ClosR/
├── backend/
│   ├── src/
│   │   ├── routes/         # authRoutes, posts, admin, validateInvite
│   │   ├── controllers/    # authController, validateInvite
│   │   ├── middleware/     # JWT auth, Multer upload
│   │   ├── config/         # DB, Redis, Socket.io, Supabase
│   │   ├── services/       # email, post logic, Redis expiry subscriber
│   │   └── validators/     # post input validation
│   └── TESTS/              # Supertest integration tests
└── mobile/
    ├── app/                # expo-router screens (sign-in, sign-up, create-post, …)
    ├── components/         # FeedScreen, CommunityChat, PostCard, ProfileScreen, …
    ├── frontend_fetch/     # typed API helpers (auth, posts, admin)
    ├── constants/          # API base URL, theme
    └── __tests__/          # component tests
```

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database
- Redis instance
- Supabase project (for image storage)
- Expo CLI (`npm install -g expo-cli`)

### Backend

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
DATABASE_URL=your_postgres_connection_string
JWT_SECRET=your_jwt_secret
REDIS_URL=your_redis_url
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_service_key
EMAIL_USER=your_smtp_email
EMAIL_PASS=your_smtp_password
```

```bash
npm run dev      # development with nodemon
npm run server   # production
```

### Mobile

```bash
cd mobile
npm install
```

Create `mobile/.env`:

```env
EXPO_PUBLIC_API_URL=http://your-backend-host:port
```

```bash
npm start        # Expo dev server
npm run ios      # iOS simulator
npm run android  # Android emulator
```

### Running Tests

```bash
# Backend
cd backend
npm test

# Mobile
cd mobile
npm test
```

## API Overview

| Method | Route | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register with email + password |
| `POST` | `/api/auth/verify` | Submit email verification code |
| `POST` | `/api/auth/login` | Login, returns JWT |
| `GET` | `/api/auth/me` | Get current user profile |
| `PATCH` | `/api/auth/profile` | Update display name / profile |
| `POST` | `/api/auth/forgot-password` | Send password reset email |
| `POST` | `/api/auth/reset-password` | Reset password with token |
| `GET` | `/api/validate-invite` | Validate apartment lock code |
| `POST` | `/posts` | Create post (multipart, optional image) |
| `GET` | `/posts` | List active posts for user's apartment |
| `POST` | `/posts/:id/like` | Toggle like on a post |
| `POST` | `/posts/:id/replies` | Add a reply |
| `GET` | `/posts/notices` | List admin notices |
| `GET` | `/admin/members` | List apartment members (admin only) |
| `DELETE` | `/admin/members/:userId` | Remove a member (admin only) |

### Socket.io Events

| Event | Direction | Description |
|---|---|---|
| `new_post` | Server → Client | New post published to apartment room |
| `post_expired` | Server → Client | Post TTL elapsed, remove from feed |
| `like_updated` | Server → Client | Updated like count for a post |
| `reply_added` | Server → Client | New reply on a post |
| `new_notice` | Server → Client | Admin notice published |
| `chatHistory` | Server → Client | Historical messages on connect |
| `receiveMessage` | Server → Client | Incoming chat message |
| `messageReaction` | Server → Client | Updated emoji reactions for a message |
| `sendMessage` | Client → Server | Send a chat message |
| `reactToMessage` | Client → Server | Toggle emoji reaction on a message |

## Team

Built as a group project for CS 4398 at Texas State University.
