# Pawback — Production Deployment & Operations Guide

## Recommended Topology (PRD §5.3)

| Layer | Provider | Key Setting |
|---|---|---|
| Frontend | **Vercel** | Root directory `frontend/`, config in [frontend/vercel.json](../frontend/vercel.json) |
| Backend | **Render** or **Railway** | Root directory `backend/`, Dockerfile [backend/Dockerfile](../backend/Dockerfile) |
| Database | **Supabase PostgreSQL** | **Production region:** `ap-south-1` (Mumbai) for India latency; **Session Pooler (`port 5432`)** with `sslmode=require` |
| Object Storage | **Supabase Storage** | Bucket `pet-photos` (public read, server-side secret key write/delete only) |
| Email | **SMTP** (Resend / Postmark / Brevo / SES) | `EMAIL_PROVIDER=smtp` |
| Payments | **Deferred** | Razorpay order/webhook milestone queued separately per PRD §17 |

---

## 1. Backend Environment Variables (Production)

```env
APP_NAME=Pawback API
ENVIRONMENT=production
DEBUG=false
API_V1_PREFIX=/api/v1
FRONTEND_URL=https://your-domain.in
ALLOWED_ORIGINS=https://your-domain.in

# Supabase Session Pooler (IPv4, port 5432, SSL enforced automatically)
DATABASE_URL=postgresql+psycopg://postgres.<project-ref>:<URL_ENCODED_PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require

# Strong 48+ byte CSPRNG secret (app refuses to start in production with placeholder secret)
SECRET_KEY=<generate-with-secrets.token_urlsafe(48)>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
# Optional if frontend and backend share parent domain (e.g. .your-domain.in)
COOKIE_DOMAIN=

# Supabase Storage (SERVER-SIDE ONLY — never expose secret key to frontend!)
STORAGE_PROVIDER=supabase
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SECRET_KEY=<rotated-server-secret-key>
SUPABASE_STORAGE_BUCKET=pet-photos
MAX_PHOTO_SIZE_MB=5

# SMTP Email Provider
EMAIL_PROVIDER=smtp
EMAIL_FROM=noreply@your-domain.in
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USERNAME=<smtp-user>
SMTP_PASSWORD=<smtp-pass>
SMTP_USE_TLS=true
```

---

## 2. Frontend Environment Variables (Vercel)

```env
VITE_API_BASE_URL=https://api.your-domain.in/api/v1
```

> **Cross-domain cookie note:** If frontend is `https://pawback.in` and backend is `https://api.pawback.in`, set `COOKIE_DOMAIN=.pawback.in` and `COOKIE_SECURE=true` so rotating `HttpOnly` refresh cookies work seamlessly. If deploying on separate top-level domains (`*.vercel.app` and `*.onrender.com`), configure a Vercel proxy rewrite or custom subdomains under one root domain to keep cookies strictly first-party (`SameSite=Lax`).

---

## 3. Pre-Launch Security & Operations Checklist

1. **Rotate credentials:** Ensure any secret key ever pasted into chat/logs (`SUPABASE_SECRET_KEY`) has been deleted & rotated in Supabase Dashboard.
2. **Verify RLS on every `public` table:** Confirm all 13 domain tables have `rowsecurity = true` (`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';`).
3. **Database backups & PITR:** Enable automated daily backups (and Point-in-Time Recovery if on Supabase Pro) and test a restore to a staging project.
4. **Rate limiting:** Swap `SlidingWindowRateLimiter` in [rate_limit.py](../backend/app/core/rate_limit.py) for a Redis-backed limiter before scaling to multiple backend workers/replicas.
5. **Health monitoring:** Configure uptime checks on:
   - `GET /api/v1/health` (liveness)
   - `GET /api/v1/health/ready` (DB connectivity)
6. **Physical QR scan test (PRD §15.5):** Print sample tags at `20 mm`, `25 mm`, `30 mm`, and `35 mm` and test across iOS Camera, Android Camera, indoor lighting, outdoor glare, and mild wear before bulk manufacturing.
7. **SMTP verification:** Test password reset, email verification, lost-mode alert, and found-pet report emails with real inbox delivery + SPF/DKIM/DMARC records.
