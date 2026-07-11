# Security & real-world considerations

## Preventing OOM from malicious sync payloads

| Control | Implementation |
| --- | --- |
| Hard body byte cap | `readJsonLimited` streams the body and aborts above **256KB** before full parse (`src/lib/http.ts`) |
| Schema validation | Zod `syncPushSchema` — UUID op ids, enum op types, max title/content lengths |
| Op batch limit | Max **50** ops per sync request |
| Content ceiling | 200,000 characters per document field |

## Authentication & authorization

- JWT in **httpOnly**, `SameSite=lax` cookies (`jose` HS256) using `JWT_SECRET`
- Passwords hashed with **bcrypt** (12 rounds)
- Middleware guards `/dashboard`, `/documents`, `/api/documents`, `/api/ai`
- Document access only via embedded `members[]` — never trust client-owned IDs alone
- **VIEWER** → `403` on sync **POST** and version restore (cannot push state)
- **EDITOR** → can edit + snapshot; **OWNER** → invite/manage members + delete

## Tenant isolation (MongoDB scoping)

Every document query is scoped by membership:

- `requireMembership(documentId, userId)` before reads/writes
- List endpoints filter `{ "members.userId": userId }`
- Member mutations require `role === OWNER`

## Secrets

Use your existing `.env`:

```env
MONGODB_URI=...
JWT_SECRET=...
```

Never commit `.env`.
