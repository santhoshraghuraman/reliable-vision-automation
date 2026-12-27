import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { dispatchDueFollowUps } from '@/services/follow-ups.service'

export async function GET(request: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET
  if (!expectedSecret || expectedSecret.length < 32) {
    return NextResponse.json({ error: 'Cron authentication is not configured' }, { status: 503 })
  }

  const authHeader = request.headers.get('authorization') || ''
  const provided = Buffer.from(authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '')
  const expected = Buffer.from(expectedSecret)
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return NextResponse.json({ error: 'Unauthorized cron request' }, { status: 401 })
  }

  try {
    const result = await dispatchDueFollowUps({ maxBatch: 10 })
    if (result.error) {
      return NextResponse.json({ status: 'ERROR', error: result.error }, { status: 500 })
    }
    return NextResponse.json({ status: 'OK', timestamp: new Date().toISOString(), ...result })
  } catch {
    return NextResponse.json({ status: 'ERROR', error: 'Cron dispatch failed' }, { status: 500 })
  }
}
