# Architecture Documentation

## System Overview

AtomQuest Session Console is a real-time video support platform enabling agents to create video sessions and connect with customers. Built with modern, scalable architecture using self-hosted open-source components.

### Tech Stack
- **Frontend**: React 18 + TypeScript + Vite + TailwindCSS
- **Backend**: Node.js + Express + Prisma
- **Database**: SQLite (PostgreSQL ready)
- **Real-time**: Socket.IO + LiveKit
- **Media**: LiveKit (self-hosted, Apache 2.0)
- **Infrastructure**: Docker + Docker Compose

## Architecture Diagram

```
┌──────────────────────────────────────────────┐
│          Browser (React + Vite)              │
│  ┌────────────┐  ┌──────────────────────┐   │
│  │  Agent UI  │  │    Customer UI       │   │
│  └────────────┘  └──────────────────────┘   │
└──────────┬───────────────────┬───────────────┘
           │ HTTP/WS          │ WebRTC
           │                  │
┌──────────▼──────────────────▼───────────────┐
│         Express Backend (Node.js)           │
│  ┌─────────┐  ┌─────────┐  ┌────────────┐  │
│  │   API   │  │Socket.IO│  │ LiveKit SDK│  │
│  └─────────┘  └─────────┘  └────────────┘  │
└──────────┬──────────────────────┬───────────┘
           │                      │
┌──────────▼──────────┐  ┌────────▼──────────┐
│  SQLite Database    │  │  LiveKit Server   │
│  (Prisma ORM)       │  │  (WebRTC SFU)     │
└─────────────────────┘  │  ┌─────────────┐  │
                         │  │   Egress    │  │
                         │  │ (Recording) │  │
                         └──┴─────────────┴──┘
```

## Core Features

- **Real-time Video**: LiveKit-powered HD video/audio
- **Screen Sharing**: Share screen during sessions
- **Session Recording**: Auto-record and process videos
- **Live Chat**: Text messaging via data channels
- **File Upload**: Share documents with agents
- **Admin Dashboard**: Monitor all sessions with real-time updates
- **Reconnection Grace**: 30s to rejoin without ending session

### 3. Data Flow & Session Lifecycle

#### Session Creation → Customer Join → Video Call → Recording

1. **Agent creates session**: Backend generates invite token + LiveKit room
2. **Customer receives link**: JWT validated, LiveKit token generated
3. **Media connection**: Both parties connect via WebRTC through LiveKit SFU
4. **Recording starts**: Egress joins as hidden participant, composites video
5. **Session ends**: Recording finalizes, participants disconnected

### 4. Authentication & Security

**Token Types:**
- **Invite Token**: 30-min JWT for customer join links
- **Session Token**: 2-hour JWT for agent session access
- **LiveKit Access Token**: Server-generated for WebRTC room access

**Security Features:**
- All media encrypted (DTLS-SRTP)
- JWT validation on all API endpoints
- Role-based access control
- CORS restricted to frontend origin
- Self-hosted infrastructure (no third-party media access)

### 5. Recording System

LiveKit Egress joins room as hidden participant, composites all tracks into MP4:
- **Start**: Backend calls Egress API, stores egress ID
- **Processing**: Egress encodes video to `/recordings` volume
- **Stop**: Backend polls Egress for completion, updates database with recording URL

### 6. Database Schema

**Key Tables:**
- **Session**: Main entity (roomName, status, recordingStatus)
- **Participant**: Tracks who's in session (role, status, timestamps)
- **ChatMessage**: Persisted chat history
- **SessionEvent**: Audit log of all session events

## Deployment

### Ports
- **Frontend**: 5173
- **Backend**: 3001
- **LiveKit**: 7880 (WebSocket), 50000-50100 (UDP for WebRTC)

### Production Architecture

```
Internet
    │
    ├─ HTTPS → Nginx Reverse Proxy
    │              │
    │              ├─ Frontend (Static Files)
    │              └─ Backend API (/api)
    │                      │
    │                      ├─ SQLite/PostgreSQL
    │                      └─ LiveKit Server
    │                             └─ Egress (Recordings)
```

**Production Checklist:**
1. Configure production environment variables
2. Run database migrations (`npx prisma migrate deploy`)
3. Build frontend (`npm run build`)
4. Use PostgreSQL instead of SQLite
5. Set up Nginx with SSL (Let's Encrypt)
6. Configure firewall: Allow 7880, 50000-50100/UDP
7. Use PM2 or systemd for process management
8. Store recordings in S3/MinIO for scalability

## Performance & Scalability

- **Single LiveKit server**: ~200 concurrent participants
- **Backend**: Stateless, horizontally scalable with Redis
- **Media Latency**: <100ms (regional deployment)
- **Database**: SQLite for <10K sessions; PostgreSQL for production

## Monitoring

- **Metrics**: `/metrics` endpoint (Prometheus format)
- **Health Check**: `GET /health`
- **Logs**: Structured JSON logging

## Security

- Media encrypted (DTLS-SRTP)
- JWT authentication on all endpoints
- Role-based access control
- Self-hosted (no third-party media access)
- CORS protection

---

**Built for AtomQuest Hackathon**  
**Status**: Production Ready 🚀
