# CollabDocs

House of Edtech — Fullstack Developer Assignment 2 (v2.1)

Built by **Ritesh Choudhary**

A local-first collaborative document editor. You can write offline, sync when you’re back online, resolve conflicts safely, and restore older versions without breaking other collaborators’ work.

- **Repo:** [github.com/RiteshDev123/CollabDocs-houseofedtech](https://github.com/RiteshDev123/CollabDocs-houseofedtech)
- **GitHub:** [RiteshDev123](https://github.com/RiteshDev123)
- **LinkedIn:** [ritesh-c-92276a228](https://www.linkedin.com/in/ritesh-c-92276a228/)
- **Live:** [add your Vercel URL here after deploy](https://collab-docs-houseofedtech.vercel.app/)

---

## What this app does

- Edit documents even when offline (IndexedDB is the primary store)
- Queue local changes and sync them when the network comes back
- Merge concurrent edits with deterministic Lamport ordering
- Save / preview / restore version snapshots
- Share docs with Owner, Editor, and Viewer roles
- Use AI helpers (summarize, improve writing, suggest title)
- See online / offline / sync status in the UI

Viewers can read and pull updates, but they cannot push edits.

---

## Tech stack

- Next.js 16 + React + TypeScript
- Tailwind CSS
- MongoDB + Mongoose
- Dexie (IndexedDB)
- JWT auth (`jose`) + bcrypt
- Gemini via Vercel AI SDK
- Vitest + GitHub Actions

---

## Setup

```bash
cp .env.example .env
```

Fill these in `.env`:

```env
MONGODB_URI=your_mongodb_uri
JWT_SECRET=your_secret
GOOGLE_GENERATIVE_AI_API_KEY=optional
```

Then:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Useful commands

```bash
npm run build   # production build
npm test        # sync + validation tests
npm run lint    # eslint
```

---

## How sync works (short version)

1. Typing writes to IndexedDB first (no network wait)
2. Pending ops sit in a local queue
3. On reconnect, the app pushes local ops and pulls remote ops
4. Merge keeps offline work and applies a deterministic order
5. Restoring a version creates new ops (history stays intact for everyone)

---

## Security notes

- Sync payloads are size-limited (256KB) and validated with Zod
- JWT cookies are httpOnly
- Every document API checks membership before access
- More detail in [SECURITY.md](./SECURITY.md)

---

## Deploy on Vercel

1. Import the GitHub repo into Vercel
2. Add env vars: `MONGODB_URI`, `JWT_SECRET` (and AI key if you want AI features)
3. Deploy

CI already runs tests, lint, and build on GitHub Actions.

---

## Author

**Ritesh Choudhary**  
GitHub · LinkedIn · also linked in the app footer
