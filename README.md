# AtomQuest Session Console 🎥

Real-time video support platform enabling agents to create video sessions and connect with customers instantly. Built with modern, self-hosted open-source components.

## ✨ Features

- **HD Video Calls** - LiveKit-powered WebRTC with ultra-low latency
- **Screen Sharing** - Share screens during support sessions
- **Session Recording** - Automatic recording with MP4 export
- **Live Chat** - Real-time text messaging via data channels
- **File Uploads** - Share documents seamlessly with agents
- **Admin Dashboard** - Monitor all active sessions in real-time
- **Smart Reconnection** - 30-second grace period for network drops
- **Self-Hosted** - Complete control, no third-party media access

## 🏗️ Architecture

```
Frontend (React + Vite) ←→ Backend (Express + Node.js) ←→ LiveKit (WebRTC SFU)
                              ↓                              ↓
                         SQLite/Prisma                  Egress (Recording)
```

**Tech Stack:**
- Frontend: React 18, TypeScript, Vite, TailwindCSS, LiveKit React Components
- Backend: Node.js, Express, Prisma ORM, Socket.IO, JWT Auth
- Media: LiveKit Server (Apache 2.0), LiveKit Egress
- Database: SQLite (PostgreSQL ready)
- Infrastructure: Docker Compose

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Docker & Docker Compose
- npm/pnpm

### 1. Clone & Install

```bash
git clone <repository-url>
cd atomquest-session-console

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 2. Configure Environment

Create `.env` files:

**Backend (`backend/.env`):**
```env
PORT=3001
DATABASE_URL=file:./prisma/dev.db
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret
JWT_SECRET=your-secure-jwt-secret
FRONTEND_URL=http://localhost:5173
```

**Frontend (`frontend/.env`):**
```env
VITE_API_URL=http://localhost:3001
VITE_WS_URL=http://localhost:3001
VITE_LIVEKIT_URL=ws://localhost:7880
```

### 3. Start Infrastructure

```bash
# Start LiveKit server, Egress, and Redis
docker-compose up -d

# Run database migrations
cd backend
npx prisma migrate dev
```

### 4. Run Development Servers

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

Access the app at `http://localhost:5173`

## 📦 Project Structure

```
atomquest-session-console/
├── backend/
│   ├── src/
│   │   ├── routes/        # API endpoints
│   │   ├── services/      # Business logic
│   │   ├── middleware/    # Auth, error handling
│   │   ├── sockets/       # Socket.IO handlers
│   │   └── index.ts       # Entry point
│   ├── prisma/
│   │   └── schema.prisma  # Database schema
│   └── recordings/        # Video storage
├── frontend/
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── pages/         # Route pages
│   │   ├── hooks/         # Custom hooks
│   │   └── services/      # API clients
│   └── public/
├── livekit/               # LiveKit config
└── docker-compose.yml     # Infrastructure
```

## 🔑 Key API Endpoints

### Sessions
- `POST /api/sessions` - Create new session
- `GET /api/sessions` - List all sessions
- `GET /api/sessions/:id` - Get session details
- `POST /api/sessions/:id/end` - End session

### Authentication
- `POST /api/auth/join` - Join session with invite token
- `GET /api/tokens/generate` - Generate LiveKit access token

### Recording
- `GET /api/recording/:sessionId/status` - Check recording status
- `GET /api/recording/:sessionId/download` - Download recording

### Admin
- `GET /api/admin/sessions` - Real-time session monitoring (Socket.IO)

## 🎯 Usage Flow

1. **Agent creates session** → System generates invite link
2. **Share link with customer** → Customer joins via unique URL
3. **Video call starts** → Both connect through LiveKit WebRTC
4. **Recording active** → Egress captures composite video
5. **Session ends** → Recording processed and available for download

## 🔒 Security

- JWT authentication on all endpoints
- Role-based access control (Agent/Customer)
- Media encryption (DTLS-SRTP)
- Self-hosted infrastructure
- CORS protection
- Secure token expiration (30min invite, 2h session)

## � Database Schema

**Core Tables:**
- `Session` - Main session entity
- `Participant` - Tracks users in sessions
- `ChatMessage` - Persisted chat history
- `SessionEvent` - Audit trail

## 🛠️ Production Deployment

### Using Docker Compose (Recommended)

```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Manual Deployment

1. Set production environment variables
2. Build frontend: `cd frontend && npm run build`
3. Deploy backend with PM2/systemd
4. Use PostgreSQL instead of SQLite
5. Configure Nginx reverse proxy with SSL
6. Open firewall ports: 7880, 50000-50100/UDP

### Environment Variables (Production)

```env
NODE_ENV=production
DATABASE_URL=postgresql://user:pass@host:5432/db
LIVEKIT_URL=wss://your-domain.com
FRONTEND_URL=https://your-domain.com
```

## � Monitoring

- **Health Check**: `GET /health`
- **Metrics**: `GET /metrics` (Prometheus format)
- **Admin Dashboard**: Real-time session monitoring

## 🐛 Troubleshooting

**Cannot connect to LiveKit:**
- Ensure Docker containers are running: `docker-compose ps`
- Check LiveKit logs: `docker logs livekit-server`

**Database errors:**
- Run migrations: `npx prisma migrate dev`
- Reset database: `npx prisma migrate reset`

**Recording not working:**
- Verify Egress container: `docker logs livekit-egress`
- Check recordings folder permissions

## 📝 Development

```bash
# Backend
npm run dev          # Start with watch mode
npm run build        # Compile TypeScript
npm run start        # Run production build

# Frontend  
npm run dev          # Start dev server
npm run build        # Build for production
npm run preview      # Preview production build

# Database
npx prisma studio    # Open database GUI
npx prisma generate  # Regenerate Prisma client
```

## 🤝 Contributing

Built for the AtomQuest Hackathon. Contributions welcome!

## 📄 License

MIT License - See LICENSE file for details

## 🌟 Acknowledgments

- [LiveKit](https://livekit.io/) - Open-source WebRTC infrastructure
- Built with ❤️ for AtomQuest Hackathon

---

**Status**: Production Ready 🚀
