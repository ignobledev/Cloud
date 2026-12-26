# CampusDrive
## 1. Project overview
Name: YOUR_NAME · Roll no: 2500320101022 · Problem 3
Summary: Private, quota-limited file sharing for ABES clubs with expiring links.
## 2. System parameters
15 MB per tenant, 10 minute links, 3 versions, PDF/PNG/JPG/DOCX. Set in `src/config.ts`.
## 3. Technical architecture
Browser → Next.js on Vercel (PaaS) → Supabase Postgres (PaaS) and Supabase Storage (object storage).
CampusDrive itself is SaaS. TODO: add diagram.
## 4. Proof of zero cost
Vercel Hobby, Supabase Free. TODO: confirm no card was entered and no paid plan started.
## 5. Scaling to 800 users
Vercel adds function instances and files go directly to storage. The free database and egress
limits are likely to be reached first. Pagination and a usage counter would reduce database load.
## 6. Setup and API
Run `supabase/schema.sql` in Supabase, copy `.env.example` to `.env.local`, `npm install`, `npm run dev`.
API: GET/POST/DELETE /api/auth · GET/POST /api/files · POST /api/files/complete ·
PATCH/DELETE /api/files/{id} · GET /api/files/{id}/download · POST /api/files/{id}/share ·
GET /s/{token} · GET /api/tenants/{id}/usage · GET /health
## 7. Important links
TODO: live demo, /health, GitHub, video.
## 8. Declaration
Individual work. AI tools used: Claude (code and guidance).
