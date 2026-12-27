import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'

const PUBLIC_PAGES = new Set(['/login', '/privacy-policy', '/data-deletion'])

function withSecurityHeaders(response: NextResponse, request: NextRequest) {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  response.headers.set('Cache-Control', 'no-store')
  if (request.nextUrl.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  return response
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // API Route Handlers enforce authorization themselves. Never rely on Proxy alone.
  if (pathname.startsWith('/api/')) return withSecurityHeaders(NextResponse.next(), request)
  if (PUBLIC_PAGES.has(pathname)) {
    // A signed-in admin should not remain on the login page.
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    if (PUBLIC_PAGES.has(pathname)) return withSecurityHeaders(NextResponse.next(), request)
    return withSecurityHeaders(NextResponse.redirect(new URL('/login?reason=configuration', request.url)), request)
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  const { data: { user }, error } = await supabase.auth.getUser()
  let isAdmin = false
  if (!error && user?.email_confirmed_at) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()
    isAdmin = profile?.role === 'admin'
  }

  if (isAdmin && pathname === '/login') {
    return withSecurityHeaders(NextResponse.redirect(new URL('/', request.url)), request)
  }
  if (!isAdmin && !PUBLIC_PAGES.has(pathname)) {
    const redirect = NextResponse.redirect(new URL('/login', request.url))
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    return withSecurityHeaders(redirect, request)
  }

  return withSecurityHeaders(response, request)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
