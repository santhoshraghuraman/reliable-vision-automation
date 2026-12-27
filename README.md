# Reliable Vision CRM

**AI-Powered Lead Automation System**

A Next.js and Supabase CRM application covering spreadsheet lead intake, validation, duplicate detection, searchable records, campaign and follow-up APIs, AI scoring services, and WhatsApp integration code. External provider configuration and end-to-end production readiness must be verified separately.

---

## Current Status: Milestone 1 — Excel → CRM → Supabase ✅

**What works right now:**
- Upload Excel files (.xlsx, .xls, .csv) with leads
- Preview and validate rows before importing
- Detect duplicate phone numbers (within file + existing in Supabase)
- Import valid leads into Supabase `leads` table
- View all leads in a searchable, filterable table
- Click any lead to see full details
- Dashboard with database-backed lead statistics

**Additional code present in this repository (integration verification required):**
- Campaign API routes and campaign lead queue operations
- AI lead-scoring and personalization services
- WhatsApp send and webhook handlers, plus automation routes
- Follow-up and queue-processing endpoints

These modules exist in source code, but their presence alone does not prove that provider credentials, Meta approval, scheduled execution, or end-to-end production workflows have been configured and validated.

**Not complete in the current UI:**
- Analytics and reporting charts — the Analytics page currently displays a “Coming Soon” state.

---

## Prerequisites

- Node.js 20.9+
- npm 9+
- A Supabase project named `reliable-vision` (already created)
- The following tables already exist in Supabase:
  - `leads`, `campaigns`, `campaign_leads`, `conversations`, `messages`, `follow_ups`, `ai_scores`, `webhook_events`, `settings`, `audit_logs`

---

## Installation

```bash
# 1. Clone the repository
git clone <your-repo-url>
cd reliable-vision

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.local.example .env.local
# Then edit .env.local with your Supabase credentials (see below)

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

Create a `.env.local` file in the project root:

```env
# Your Supabase project URL
# Found in: Supabase Dashboard → Project Settings → API → Project URL
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co

# Your Supabase anon/public key (safe for browser)
# Found in: Supabase Dashboard → Project Settings → API → Project API keys → anon (public)
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...

# Your Supabase service role key (SERVER-SIDE ONLY — NEVER expose in browser)
# Found in: Supabase Dashboard → Project Settings → API → Project API keys → service_role
# This is used ONLY in /api/leads/import (Next.js API route)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...
```

> ⚠️ **Security**: Never commit `.env.local` to git. Never expose the service role key in browser code. The `.gitignore` already excludes all `.env*` files.

---

## Supabase Setup

### Required: Row Level Security for Reads

The current Milestone 1 browser client reads the `leads` table with the Supabase anon (publishable) key, and this milestone does not yet include user authentication. The dashboard therefore depends on the database policies that apply to the `anon` role.

**Development only:** a broad anonymous `SELECT` policy (for example, `USING (true)`) can expose lead records to anyone who can reach the application. Use synthetic data in a non-production Supabase project while testing this unauthenticated milestone. Do not apply a public read policy to real customer or lead data.

**Before production use:** implement authentication and restrictive row-level security so each signed-in user can access only the records they are authorised to see. Verify this with both authorised and unauthorised accounts.

### Required: Lead Import via Service Role

The `/api/leads/import` route uses the **service role key** server-side. This bypasses RLS for inserts. No additional RLS setup needed for inserts.

### Column Requirements for `leads` table

The importer expects these columns to exist:

| Column | Type | Description |
|---|---|---|
| `id` | uuid (auto-generated) | Primary key |
| `name` | text | Lead name |
| `phone` | text | Normalized phone number |
| `business` | text (nullable) | Business name |
| `category` | text (nullable) | Business category |
| `status` | text | HOT / WARM / COLD |
| `source` | text | Import source (excel, api, etc.) |
| `is_eligible` | boolean | Whether lead can be contacted |
| `opted_out` | boolean | Whether lead opted out |
| `requirement` | text (nullable) | Lead requirement notes |
| `last_contacted` | timestamptz (nullable) | Last contact timestamp |
| `last_replied` | timestamptz (nullable) | Last reply timestamp |
| `created_at` | timestamptz | Created timestamp |
| `updated_at` | timestamptz | Updated timestamp |

---

## Excel Import Flow

1. **Click "Upload Excel"** on the Leads page
2. **Select file** (.xlsx, .xls, or .csv)
3. **File is parsed client-side** — no server upload for parsing
4. **Column normalization**: `Name/name/NAME → name`, `Phone/phone/PHONE → phone`, etc.
5. **Row validation**:
   - Missing name → invalid
   - Missing phone → invalid
   - Malformed phone → invalid
   - Duplicate within file → skipped
6. **Supabase duplicate check**: phones already in the `leads` table → skipped
7. **Import preview dialog** shows:
   - Total rows
   - Valid rows (ready to import)
   - Duplicates (skipped)
   - Invalid rows with reasons
8. **Click Import** → valid rows are sent to `/api/leads/import` (server-side)
9. **Results shown** — imported count, failed count, any errors
10. **Leads page refreshes** automatically

### Supported Excel Column Names

| Normalized | Accepted Variants |
|---|---|
| `name` | name, Name, NAME, Full Name, fullname |
| `phone` | phone, Phone, PHONE, Mobile, mobile, contact |
| `business` | business, Business, BUSINESS, Company, company, firm |
| `category` | category, Category, CATEGORY, type, Type, industry |

---

## Project Structure

```
reliable-vision/
├── app/                          # Next.js App Router
│   ├── api/leads/import/route.ts # Secure import API (service role)
│   ├── layout.tsx                # Root layout with sidebar
│   ├── page.tsx                  # Dashboard
│   ├── leads/
│   │   ├── page.tsx              # Leads list + upload
│   │   └── [id]/page.tsx         # Lead detail
│   ├── campaigns/page.tsx        # Stub
│   ├── conversations/page.tsx    # Stub
│   ├── follow-ups/page.tsx       # Stub
│   ├── analytics/page.tsx        # Stub
│   └── settings/page.tsx         # Settings
├── components/
│   ├── dashboard/StatsCard.tsx
│   ├── layout/Sidebar.tsx
│   ├── layout/Header.tsx
│   ├── leads/
│   │   ├── LeadTable.tsx
│   │   └── LeadDetail.tsx
│   ├── ui/                       # Design system components
│   └── upload/
│       ├── ExcelUploader.tsx
│       └── ImportPreview.tsx
├── lib/
│   ├── types.ts                  # All TypeScript interfaces
│   ├── supabase.ts               # Browser client (anon key)
│   ├── supabase-server.ts        # Server client (service role)
│   ├── excel-parser.ts           # xlsx parsing
│   ├── validators.ts             # Row validation + dedup
│   └── phone-utils.ts            # Phone normalization
├── services/
│   ├── leads.service.ts          # Supabase CRUD + import
│   ├── campaigns.service.ts      # Stub
│   ├── conversations.service.ts  # Stub
│   ├── ai.service.ts             # Stub (future Gemini)
│   └── webhook.service.ts        # Stub (future n8n)
└── .env.local.example
```

---

## Future Integration Points

The codebase is structured to add these integrations without rebuilding:

### n8n Automation
- **File**: `services/webhook.service.ts`
- **API Route**: Create `app/api/webhooks/n8n/route.ts`
- **Trigger**: After lead import, POST to n8n webhook → start qualification workflow

### Gemini AI Scoring
- **File**: `services/ai.service.ts`
- **API Route**: Create `app/api/ai/score/route.ts`
- **Flow**: n8n calls Gemini → updates `ai_scores` table → updates `leads.status` (HOT/WARM/COLD)

### WhatsApp Cloud API
- **File**: `services/conversations.service.ts`
- **API Route**: Create `app/api/webhooks/meta/route.ts` for inbound messages
- **Flow**: Outbound via n8n → Meta Cloud API; Inbound via Meta Webhook → our route → Supabase

### Architecture Flow (Future)
```
CRM (Excel Upload)
    ↓
Supabase (leads table)
    ↓
n8n (workflow trigger)
    ↓
Gemini (qualification)
    ↓
WhatsApp Cloud API (outbound)
    ↓
Customer
    ↓
Meta Webhook (inbound)
    ↓
n8n (process reply)
    ↓
Supabase (update conversation)
    ↓
Gemini (classify HOT/WARM/COLD)
    ↓
Human takeover (if HOT)
```

---

## Development Commands

```bash
# Start development server
npm run dev

# Type check
npx tsc --noEmit

# Lint
npm run lint

# Build for production
npm run build
```

---

## Security Checklist

- [x] Supabase service role key is server-side only (`lib/supabase-server.ts`)
- [x] Browser client uses anon key only (`lib/supabase.ts`)
- [x] `.env.local` is gitignored
- [x] No credentials hard-coded in source
- [ ] RLS policies configured in Supabase (do this before going to production)
- [ ] Add authentication before exposing to the internet

---

## Known Limitations (Milestone 1)

1. The current `isAuthorizedApiRequest` helper accepts same-origin request metadata or a configured server API secret; same-origin / Referer checks are not user authentication and can be forged by direct HTTP clients.
2. Several server routes use the Supabase service-role client. Do not expose this deployment to real lead data until every privileged route enforces a real authenticated identity and role, and restrictive RLS is verified.
3. Current browser-side reads use the anon key; broad anonymous SELECT access is unsafe for real lead data. Add authentication and restrictive RLS before production.
3. No real-time push updates — must click Refresh to see new data
4. Supabase Realtime subscription can be added to `services/leads.service.ts` without breaking changes
5. Large Excel files (10,000+ rows) may be slow in the browser — consider chunked upload for production scale

---

*Reliable Vision CRM — Milestone 1 Complete*
*Built with Next.js 16.3.1, React 19, TypeScript, Tailwind CSS 4, Supabase*

## Security & Administrator Access

The CRM dashboard and data APIs require a verified Supabase Auth account whose `public.profiles.role` is `admin`. There is no public administrator sign-up page. The login screen is `/login`; the profile-role check is enforced by the Next.js 16 `proxy.ts` and independently by each protected API handler.

### Required environment configuration

- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for Supabase Auth in the browser and server-side session verification.
- Set `SUPABASE_SERVICE_ROLE_KEY` only as a server-side Vercel environment variable. Never expose it to client code or use a `NEXT_PUBLIC_` prefix.
- Set `N8N_API_SECRET` and `CRON_SECRET` to unique random values with at least 32 characters. Keep them in server-side settings only.
- Set `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET`; the webhook now fails closed if signature validation is not configured.
- Configure the Meta webhook to use the matching verification token and app secret.

### Supabase Auth setup

1. Apply the Stage 2/3 Supabase migrations and the new `20261227000000_security_hardening.sql` migration. The new forward migration removes the previously-open `import_batches` policy and restricts self-created profiles to the `user` role. It also replaces the admin signup allow-list trigger.
2. Create or confirm the administrator account in Supabase Auth using an email address explicitly allowed by the `handle_new_user` trigger in the migration. Verify the email.
3. Confirm that the matching row in `public.profiles` has `role = 'admin'`. Do not make ordinary users administrators.
4. Configure the Vercel environment variables and redeploy.
5. Test that a signed-out visitor is redirected to `/login`, a non-admin authenticated user cannot access the dashboard or APIs, and an administrator can sign in and use the CRM.

### Operational notes

- The cron endpoint accepts only an `Authorization: Bearer` header and requires `CRON_SECRET`; it no longer accepts secrets in query strings.
- The Meta WhatsApp webhook requires a valid `x-hub-signature-256` HMAC on every POST.
- Rotate any credentials that were exposed in old configuration or source-control history. Removing a file from the latest commit does not revoke or erase old Git history.
- Keep the Supabase service-role key private and apply least-privilege RLS policies in Supabase. Application-side checks do not replace database security.