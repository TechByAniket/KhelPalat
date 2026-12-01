# KhelPalat — Real-Time Cricket League & Auction Platform

KhelPalat is a responsive, multi-league cricket tournament and IPL-style live player auction platform designed for local turf, gully, society, and corporate cricket leagues.

## Key Capabilities
- **Multi-League Isolation:** Independent leagues with custom rules, categories, teams, players, and strict role-based access control.
- **Role-Based Workspaces:** Super Admin, League Organizer, Auctioneer Console, Team Owner Mobile/Desktop Dashboard, and Public Projector Mode (`/public/:slug`).
- **Server-Authoritative Real-Time Engine:** Socket.IO rooms + PostgreSQL `SELECT ... FOR UPDATE` transactional bidding + anti-sniping countdown timer + idempotent bid keys.
- **Purse Protection & Auditability:** Minimum squad reserve validation, immutable purse ledger, and audited manual overrides with mandatory reasons.
- **Analytics & Exports:** 13 live metrics, 9 leaderboards, 6 Recharts visualizations, and multi-sheet Excel (`.xlsx`) / CSV exports.

## Tech Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, TanStack Query, Socket.IO Client, Recharts, SheetJS (`xlsx`)
- **Backend:** Node.js, Express, TypeScript, Socket.IO, Prisma ORM, PostgreSQL, JWT, Zod

## Quick Start (Local Development)

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run prisma:generate
```
If you do not have an external PostgreSQL server running locally, initialize & seed the built-in dev PostgreSQL cluster:
```bash
npm run db:setup:dev
# Terminal 1 (keep local PostgreSQL running):
npm run db:dev
# Terminal 2 (API + Socket.IO server):
npm run dev
```
*(For Supabase/Neon/external PostgreSQL, set `DATABASE_URL` in `backend/.env` and run `npm run prisma:push && npm run prisma:seed && npm run dev`.)*

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Demo Seed Accounts (Password: `KhelPalat@123`)
- **Super Admin:** `superadmin@khelpalat.in`
- **League Organizer:** `organizer@mumbaiturf.in`
- **Auctioneer:** `auctioneer@mumbaiturf.in`
- **Team Owners:** `owner.ast@mumbaiturf.in`, `owner.bbl@mumbaiturf.in`, `owner.dch@mumbaiturf.in`, `owner.jry@mumbaiturf.in`

## Testing
```bash
cd backend
npm test
```
