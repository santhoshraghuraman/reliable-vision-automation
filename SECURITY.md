# Reliable Vision Security

## Authentication and authorization

- Dashboard pages are gated by the Next.js 16 `proxy.ts` using Supabase Auth and the `public.profiles.role` value.
- Protected API Route Handlers independently call `isAuthorizedApiRequest`. It accepts either a verified Supabase Auth administrator session or a constant-time checked server-to-server `N8N_API_SECRET` bearer token only for `GET /api/leads`, `POST /api/automation/test-message`, and `POST /api/automation/send`. The same bearer is accepted by the inbound webhook relay only at `/api/whatsapp/webhook`; it does not grant access to other admin APIs.
- Fetch Metadata and Referer headers are not authentication and are not trusted.
- The Supabase service-role key is server-only and must never be exposed in browser code.

## Required secrets

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `N8N_API_SECRET`, `CRON_SECRET`, `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET` in the Vercel environment as applicable. Use unique high-entropy values. Never commit real credentials.

## Webhooks and scheduled work

- WhatsApp webhook POST requests must pass Meta's `x-hub-signature-256` HMAC verification, or the trusted n8n relay must present the scoped `N8N_API_SECRET` bearer. Missing secrets fail closed.
- Cron follow-ups require a 32-character or longer `CRON_SECRET` sent in an Authorization Bearer header. Query-string secrets are rejected.

## Administrator provisioning

Apply the Stage 2/3 migrations and `20261227000000_security_hardening.sql`, then create/verify the owner account in Supabase Auth and verify that its profile role is `admin`. The forward migration removes the old unrestricted import-batch policy and limits self-created profiles to the `user` role. New users must not be granted admin privileges through browser-controlled metadata.

## Incident response

Rotate all credentials that may have appeared in old files or Git history. Removing a file from the current branch does not remove historical copies or invalidate the credential. Review Supabase Auth users, database roles, Vercel environment variables, Meta/WhatsApp tokens and n8n credentials after any suspected exposure.
