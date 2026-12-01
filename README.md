# KhelPalat — Real-Time Cricket League & Auction Platform

KhelPalat is a modern, responsive, multi-league cricket tournament and IPL-style live player auction platform designed for local turf, gully, society, and corporate cricket leagues.

## Key Capabilities
- **Multi-League Isolation:** Independent leagues with custom rules, categories, teams, players, and user roles.
- **Role-Based Dashboards:** Super Admin, League Organizer, Auctioneer Console, Team Owner Mobile/Desktop Dashboard, and Public Projector Mode.
- **Server-Authoritative Real-Time Engine:** Socket.IO rooms + PostgreSQL `FOR UPDATE` transactional bidding + anti-sniping countdown timer.
- **Purse Protection & Auditability:** Minimum squad reserve validation, immutable purse ledger, and audited manual overrides.
- **Analytics & Exports:** Real-time leaderboards, dynamic charts, and CSV/Excel squad and auction history exports.

## Tech Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, TanStack Query, Socket.IO Client, Recharts
- **Backend:** Node.js, Express, TypeScript, Socket.IO, Prisma ORM, PostgreSQL, JWT

## Getting Started

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
