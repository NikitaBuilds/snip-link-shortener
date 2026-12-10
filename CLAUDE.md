@AGENTS.md

# Starter notes

- Stack: Next.js (App Router, TypeScript, Tailwind 4), local Supabase, TanStack React Query v5, zod, sonner.
- Supabase clients: `utils/supabase/client.ts` (browser), `utils/supabase/server.ts` (server). Keys are in `.env.local` (local stack only).
- Cache Components is on: in server code call `await connection()` (from `next/server`) before reading cookies or the database at request time.
- Database changes: `supabase migration new <name>`, write SQL in `supabase/migrations/`, then `supabase db reset`. Studio: http://127.0.0.1:54323.
- Client data: React Query via `components/providers.tsx` and `lib/get-query-client.ts`.
- Run: `npm run dev`. Check: `npx tsc --noEmit` and `npm run lint`.
