# 📹 JodeXmeet

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![React](https://img.shields.io/badge/React-19-blue)](https://react.dev/)
[![LiveKit](https://img.shields.io/badge/LiveKit-Self--Hosted-cyan)](https://livekit.io/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-green)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)](https://www.typescriptlang.org/)

**JodeXmeet** is a secure, self-hosted video meeting platform (Microsoft Teams / Zoom alternative) built with **LiveKit WebRTC**, **React**, **TypeScript**, and **Express**. Everything runs locally on your machine — ensuring 100% data privacy with zero third-party cloud API costs.

---

## 🌟 Key Features

- 🎥 **Instant Meetings**: Create or join video conference rooms instantly with shareable links.
- 🔊 **HD Audio & Video**: Ultra-low latency real-time communication powered by self-hosted LiveKit WebRTC media servers.
- 🖥️ **Screen Sharing**: High-resolution screen and application window sharing.
- 💬 **In-Meeting Chat**: Real-time participant chat built using LiveKit data channels.
- 🎛️ **Meeting Controls**: Mute/unmute microphone, toggle camera on/off, screen share, and room exit.
- 📱 **Responsive Grid**: Adaptive layout displaying participant video tiles seamlessly.
- 🔒 **Self-Hosted & Private**: Complete control over your media stream data using Dockerized LiveKit.

---

## 🛠️ Tech Stack

- **Web App (`apps/web`)**: React 19, Vite, TypeScript, Tailwind CSS, `@livekit/components-react`
- **Backend Server (`server`)**: Node.js, Express.js, TypeScript, `livekit-server-sdk`
- **Media Server (`livekit`)**: LiveKit Server running locally via Docker
- **Monorepo Structure**: `npm` Workspaces

---

## 📁 Repository Structure

```text
jodeXmeet/
├── apps/
│   ├── web/                  # React + Vite web client
│   └── mobile/               # React Native / Expo mobile app scaffold
├── server/                   # Express + TypeScript API server & token generator
├── livekit/                  # LiveKit server Docker configuration & yaml files
├── package.json              # Monorepo root script & workspace configuration
├── .env.example              # Environment variables template
└── README.md                 # Project documentation
```

---

## 🚀 Getting Started

### **Prerequisites**
- [Node.js](https://nodejs.org/) (v20+ LTS recommended)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Running for local LiveKit server)
- [Git](https://git-scm.com/)

---

## 📦 Installation & Setup

1. **Clone the Repository:**
   ```bash
   git clone https://github.com/Sanika-mhatre/jodeXmeet.git
   cd jodeXmeet
   ```

2. **Install Workspace Dependencies:**
   ```bash
   npm install
   ```

3. **Environment Configuration:**
   ```bash
   cp server/.env.example server/.env
   ```

---

## ⚡ Running Locally

1. **Start LiveKit Media Server (Docker):**
   ```bash
   npm run dev:livekit
   ```

2. **Start Express Backend Server (Port 5000):**
   ```bash
   npm run dev:server
   ```

3. **Start Web Frontend Client (Port 5173):**
   ```bash
   npm run dev:web
   ```

4. **Access in Browser:**
   Navigate to `http://localhost:5173` to create or join a meeting room.

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).
