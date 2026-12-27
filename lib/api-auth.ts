import { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import crypto from 'crypto'

/**
 * Authorize a verified Supabase admin session or a trusted server-to-server N8N call.
 * Fetch Metadata / Referer headers are not authentication and are never trusted.
 */
export async function isAuthorizedApiRequest(req: NextRequest): Promise<boolean> {
  const authHeader = req.headers.get('authorization')
  const apiSecret = process.env.N8N_API_SECRET

  if (apiSecret && authHeader?.startsWith('Bearer ')) {
    const provided = Buffer.from(authHeader.slice('Bearer '.length))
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
        // Route handlers cannot safely persist a token refresh onto the incoming request.
        // The Proxy refreshes auth cookies before protected pages are rendered.
        setAll: () => undefined,
      },
    })

    // getUser() verifies the access token with Supabase Auth; do not trust getSession() alone.
    const { data: { user }, error: userError } = await supabase.auth.getUser()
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
