# Architecture & 3-Phase Rollout

1. **Phase 1 (Ready Now):** Local study platform (`apps/web`), typed 2023 NEC content (`content/` + `packages/content`), SM-2 spaced repetition + NEC calculators (`packages/assessment`), and automated tests (`tests/`).
2. **Phase 2 (Database Sync):** Copy `packages/database/.env.example` to `.env`, point `DATABASE_URL` at PostgreSQL (local Docker or Ubuntu server), and run `pnpm db:push`.
3. **Phase 3 (Commercial Launch):** Add authentication (Auth.js / Clerk) and Stripe billing to `apps/web`, and wire CRUD forms into `apps/admin`.
