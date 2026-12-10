# trawoo!

Plan trips with friends. Built with Next.js 15, TypeScript, Tailwind v4, Firebase Auth (Google) and Cloud Firestore.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
```

The Firebase web config lives in `.env.local` (see `.env.example`). It is public by design; the Firestore rules are what protect the data.

### One-time Firebase setup

1. **Authentication → Sign-in method:** enable **Google**.
2. **Authentication → Settings → Authorized domains:** add your production domain. `localhost` is already there.
3. **Deploy the security rules:**
   ```bash
   firebase deploy --only firestore
   ```

No composite indexes are needed. Every query uses equality, array-contains or single-field ranges, and sorting happens on the client.

## Deploy

Deploy to Vercel or any Node host (`npm run build && npm start`). The app needs a server for one route, `/api/resolve-maps`, which expands `maps.app.goo.gl` short links. It only fetches Google hosts over HTTPS.

## Data model

| Path | Contents | Who |
|---|---|---|
| `users/{uid}` | name, handle, photo (no email) | read: signed-in · write: self |
| `handles/{handle}` | `{uid}`, keeps usernames unique | create once, owner deletes |
| `emails/{email}` | `{uid}`, exact-match lookup only | get only, never listed |
| `friendRequests/{from_to}` | pending request | sender / recipient |
| `friendships/{a_b}` | `users: [a, b]` (sorted) | created only by the request's recipient |
| `trips/{id}` | name, emoji, dates, `visibility`, `memberIds`, `viewerIds`, `placeCount` | see below |
| `trips/{id}/places/{id}` | name, url, address, lat/lng, note, date, time, emoji, `order`, `likes`, `goers` (who splits its costs, `[]` = whole crew), `treats` (people covering part of its bill: `{by, pct}` or `{by, baht}`) | members edit · viewers can only ❤️ |
| `trips/{id}/activity/{id}` | append-only timeline | members create |
| `trips/{id}/expenses/{id}` | amount (baht), label, `placeId` (`""` = not tied to a place), `paidBy`, `splitWith` (`[]` = whole crew), `treats` (other costs only), createdBy | anyone who can view reads · members add/edit/delete |
| `trips/{id}/payments/{id}` | paybacks `from` → `to`, amount (baht), `scope` (`""` = whole trip; older ones may carry picked places). Doc id comes from the transfer and the payments seen, so marking the same transfer twice is refused | members read · payer or payee marks · creator undoes |
| `payQrs/{uid}` | PromptPay QR picture as a small JPEG data URL, `rev` | read: self + friends · write: self |
| `trips/{id}/payQrs/{uid}` | copy of a member's PromptPay QR, kept in sync by `rev` | read: members · write: self · delete: self or owner |

**Trip access**
- **Members** (the owner plus invited friends) can read and edit the plan. Only the owner can change sharing, manage the crew or delete the trip. Members can leave.
- **Viewers** depend on `visibility`:
  - `private`: crew only.
  - `friends`: any friend of the owner, checked live against `friendships`, so unfriending removes access right away.
  - `selected`: uids listed in `viewerIds`.

Dates are stored as `YYYY-MM-DD` strings, which avoids timezone bugs. Place order uses fractional `order` values, so a drag-and-drop usually writes a single document.
