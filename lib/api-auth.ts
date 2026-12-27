import { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import crypto from 'crypto'

/**
 * Authorize either a verified Supabase administrator session or a trusted
 * server-to-server N8N request. Browser Fetch Metadata and Referer headers
 * are not credentials and are never treated as authentication.
 */
export async function isAuthorizedApiRequest(req: NextRequest): Promise<boolean> {
  const authHeader = req.headers.get('authorization') || ''
  const apiSecret = process.env.N8N_API_SECRET

  // Keep the n8n token narrowly scoped to the three CRM routes used by
  // the checked-in TEST MODE workflow. It is not an administrator credential.
  const n8nAllowedRoutes = new Set([
    'GET /api/leads',
    'POST /api/automation/test-message',
    'POST /api/automation/send',
  ])
  if (
    apiSecret &&
    apiSecret.length >= 32 &&
    n8nAllowedRoutes.has(`${req.method.toUpperCase()} ${req.nextUrl.pathname}`) &&
    authHeader.startsWith('Bearer ')
  ) {
    const provided = Buffer.from(authHeader.slice(7))
    const expected = Buffer.from(apiSecret)
    if (provided.length === expected.length && crypto.timingSafeEqual(provided, expected)) {
      return true
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) return false

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: () => undefined,
      },
    })

    // Read the cookie-backed session, then ask Supabase Auth to verify its token.
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !session?.access_token) return false
    const { data: { user }, error: userError } = await supabase.auth.getUser(session.access_token)
    if (userError || !user || !user.email_confirmed_at) return false

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    return !profileError && profile?.role === 'admin'
  } catch {
    return false
  }
}
