# AVI Meet

**Secure self-hosted video meetings for teams.**

A Microsoft Teams-like video calling MVP built with LiveKit (self-hosted), React, and Node.js. Everything runs locally on your machine — no cloud services, no paid APIs.

![Tech Stack](https://img.shields.io/badge/React-19-blue) ![LiveKit](https://img.shields.io/badge/LiveKit-Self--Hosted-cyan) ![Node.js](https://img.shields.io/badge/Node.js-Express-green) ![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)

---

## Features

- ✅ **Create & Join Meetings** — Instant room creation with shareable invite links
- ✅ **HD Video & Audio** — Powered by LiveKit WebRTC
- ✅ **Screen Sharing** — Share your screen with participants
- ✅ **Meeting Controls** — Mute/unmute, camera on/off, screen share, leave
- ✅ **Participant Tiles** — See all participants in a responsive grid
- ✅ **Meeting Chat** — In-meeting text chat via LiveKit data channels
- ✅ **Copy Invite Link** — One-click invite sharing
- ✅ **Self-Hosted** — Everything runs on your laptop via Docker
- ✅ **Clean Architecture** — Ready for Flutter/Dart mobile conversion

---

## Prerequisites

Make sure you have these installed:

| Tool | Version | Download |
|------|---------|----------|
| **Node.js** | LTS (20+) | [nodejs.org](https://nodejs.org/) |
| **Docker Desktop** | Latest | [docker.com](https://www.docker.com/products/docker-desktop/) |
| **Git** | Latest | [git-scm.com](https://git-scm.com/) |

---

## Quick Start

### 1. Clone and Install

```bash
git clone <your-repo-url> avi-meet
cd avi-meet
npm install
```

### 2. Set Up Environment

```bash
# Copy the backend environment file
cp server/.env.example server/.env
```

The default values work for local development (`devkey` / `devsecret`).

### 3. Start LiveKit Server (Docker)

Make sure Docker Desktop is running, then:

```bash
npm run dev:livekit
```

You should see LiveKit server logs. Keep this terminal open.

### 4. Start Backend Server

Open a **new terminal**:

```bash
npm run dev:server
```

You should see:
```
🚀 ═══════════════════════════════════════════
   AVI Meet Server running on port 5000
   Health:    http://localhost:5000/health
═══════════════════════════════════════════════
```

### 5. Start Web App

Open another **new terminal**:

```bash
npm run dev:web
```

### 6. Open in Browser

Navigate to: **http://localhost:5173**

---

## Test the Full Flow

1. Open **http://localhost:5173** in Chrome/Edge
2. Click **Create New Meeting**
3. Enter your name (e.g., "Alice") and a meeting title
4. Click **Create & Go to Lobby**
5. In the lobby, click **Copy Invite Link**
6. Open a **new browser tab** (or incognito window)
7. Paste the invite link
8. Enter a different name (e.g., "Bob")
9. Click **Join Meeting** in the lobby
10. Both tabs should now show the video conference!
11. Test: **mute, camera toggle, screen share, chat, and leave**

---

## Project Structure

```
avi-meet/
├── package.json              # Root monorepo config (npm workspaces)
├── .gitignore
├── .env.example
├── README.md
│
├── livekit/                  # LiveKit Docker configuration
│   ├── livekit.yaml          # Server config (ports, API keys)
│   └── docker-compose.yml    # Docker service definition
│
├── apps/
│   ├── web/                  # React + Vite + Tailwind web app
│   │   ├── src/
│   │   │   ├── routes/       # Pages (Home, Lobby, Room)
│   │   │   ├── components/   # Reusable UI components
│   │   │   ├── services/     # API client
│   │   │   └── utils/        # Constants
│   │   └── ...
│   │
│   └── mobile/               # Expo + React Native scaffold
│       ├── src/
│       │   ├── screens/      # Mobile screens
│       │   ├── components/   # Mobile UI components
│       │   ├── services/     # API client
│       │   └── notes/        # Flutter migration plan
│       └── ...
│
├── server/                   # Express + TypeScript backend
│   ├── src/
│   │   ├── config/           # Environment config
│   │   ├── routes/           # API routes
│   │   ├── controllers/      # Request handlers
│   │   ├── services/         # Business logic (LiveKit, meetings)
│   │   ├── types/            # Server-side types
│   │   └── utils/            # Helpers
│   └── ...
│
└── packages/
    ├── types/                # Shared TypeScript types (@avi-meet/types)
    └── api-client/           # Shared API client (@avi-meet/api-client)
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/api/meetings/create` | Create a new meeting |
| `POST` | `/api/meetings/token` | Get LiveKit access token |
| `GET` | `/api/meetings/:roomName` | Get meeting details |

---

## Available Scripts

Run from the project root:

| Script | Command | Description |
|--------|---------|-------------|
| Start LiveKit | `npm run dev:livekit` | Start LiveKit server via Docker |
| Start Backend | `npm run dev:server` | Start Express server (port 5000) |
| Start Web | `npm run dev:web` | Start Vite dev server (port 5173) |
| Start Mobile | `npm run dev:mobile` | Start Expo dev server |
| Build Web | `npm run build:web` | Build web app for production |
| Build Server | `npm run build:server` | Compile TypeScript server |

---

## Troubleshooting

### Docker not running
```
Error: Cannot connect to the Docker daemon
```
→ Open Docker Desktop and make sure it's running.

### Port already in use
```
Error: listen EADDRINUSE :::5000
```
→ Kill the process using the port:
```powershell
# Windows PowerShell
netstat -ano | findstr :5000
taskkill /PID <PID> /F
```

### Camera/Microphone permission denied
→ Chrome will ask for permissions when joining a room. Click **Allow**.
→ If denied, click the camera icon in the address bar to re-enable.

### Backend not responding
→ Make sure `npm run dev:server` is running in a separate terminal.
→ Check http://localhost:5000/health — should return `{"status":"ok"}`.

### LiveKit connection failed
→ Make sure Docker Desktop is running.
→ Make sure `npm run dev:livekit` shows logs without errors.
→ The LiveKit server runs on `ws://localhost:7880`.

### npm install fails with workspace errors
→ Make sure you're running `npm install` from the project root (`avi-meet/`).
→ Try `npm install --legacy-peer-deps` if there are peer dependency conflicts.

---

## Environment Variables

### Backend (`server/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `5000` | Express server port |
| `CLIENT_URL` | `http://localhost:5173` | Web client URL (for CORS) |
| `LIVEKIT_API_KEY` | `devkey` | LiveKit API key (matches livekit.yaml) |
| `LIVEKIT_API_SECRET` | `devsecret` | LiveKit API secret |
| `LIVEKIT_URL` | `ws://localhost:7880` | LiveKit WebSocket URL |

---

## Mobile App (React Native / Expo)

The mobile app is a **scaffold** — screens and navigation are built, but LiveKit video requires native modules that don't work in Expo Go.

To run with video:
1. Install Android Studio + Java JDK
2. Run `npx expo run:android` (creates a dev build)
3. Install `@livekit/react-native` and `@livekit/react-native-webrtc`

See [LiveKit Expo Quickstart](https://docs.livekit.io/realtime/quickstarts/expo/) for details.

---

## Future Roadmap

- [ ] 🔐 **Authentication** — User accounts with email/password or OAuth
- [ ] 🗄️ **Database** — PostgreSQL / Supabase for persistent storage
- [ ] 👥 **Workspaces** — Teams, channels, and member management
- [ ] 📅 **Meeting Scheduling** — Calendar integration
- [ ] 🎬 **Recording** — Record meetings to cloud storage
- [ ] 🤖 **AI Meeting Summary** — Transcription and action items
- [ ] 📊 **Attendance** — Track who joined and for how long
- [ ] 📱 **Flutter Mobile App** — See `apps/mobile/src/notes/FLUTTER_MIGRATION_PLAN.md`

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Web Frontend | React 19 + Vite + TypeScript + Tailwind CSS |
| Mobile (Scaffold) | Expo + React Native + TypeScript |
| Backend | Node.js + Express + TypeScript |
| Video/Audio | LiveKit (self-hosted via Docker) |
| Validation | Zod |
| Monorepo | npm workspaces |
| Auth (MVP) | Guest identity (no password) |
| Database (MVP) | In-memory Map |

---

## License

MIT
