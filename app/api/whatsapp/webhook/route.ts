import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { processInboundWhatsAppMessage, processWhatsAppStatusUpdate } from '@/services/whatsapp.service'

/**
 * Meta Webhook Verification (GET)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN
  if (!expectedToken) {
    return NextResponse.json({ error: 'Webhook verification is not configured' }, { status: 503 })
  }

  const provided = Buffer.from(token || '')
  const expected = Buffer.from(expectedToken)
  if (mode === 'subscribe' && provided.length === expected.length && crypto.timingSafeEqual(provided, expected)) {
    console.log('[WhatsApp Webhook] Verification handshake successful')
    return new Response(challenge, { status: 200 })
  }

  return new Response('Forbidden', { status: 403 })
}

/**
 * Meta Webhook Event Handler (POST)
 */
export async function POST(request: NextRequest) {
  try {
    const arrayBuffer = await request.arrayBuffer()
    const rawBodyBuffer = Buffer.from(arrayBuffer)
    const rawBody = rawBodyBuffer.toString('utf8')
    
    // Authenticate either the original Meta webhook signature or the
    // explicitly trusted n8n relay. The n8n bearer secret is independently
    // scoped to this one endpoint and must be at least 32 characters.
    const appSecret = process.env.WHATSAPP_APP_SECRET
    const signature = request.headers.get('x-hub-signature-256')

    if (signature) {
      if (!appSecret) {
        return NextResponse.json({ error: 'Meta webhook signature validation is not configured' }, { status: 503 })
      }
      const hmac = crypto.createHmac('sha256', appSecret)
      const digest = Buffer.from('sha256=' + hmac.update(rawBodyBuffer).digest('hex'), 'utf8')
      const checksum = Buffer.from(signature, 'utf8')
      if (checksum.length !== digest.length || !crypto.timingSafeEqual(digest, checksum)) {
        console.error('[WhatsApp Webhook] Invalid signature.')
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
      }
    } else {
      const n8nSecret = process.env.N8N_API_SECRET || ''
      const authorization = request.headers.get('authorization') || ''
      const provided = Buffer.from(authorization.startsWith('Bearer ') ? authorization.slice(7) : '')
      const expected = Buffer.from(n8nSecret)
      if (n8nSecret.length < 32 || provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
        return NextResponse.json({ error: 'Unauthorized webhook relay' }, { status: 401 })
      }
    }

    let body
    try {
      body = JSON.parse(rawBody)
    } catch {
      body = {}
    }
    
    const castedBody = body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{
              from?: string
              id?: string
              timestamp?: string
              type?: string
              text?: { body?: string }
            }>
            statuses?: Array<{
              id?: string
              status?: string
              recipient_id?: string
              timestamp?: string
              errors?: unknown[]
            }>
          }
        }>
      }>
    }

    const entries = body.entry || []

    for (const entry of entries) {
      const changes = entry.changes || []
      for (const change of changes) {
        const value = change.value

        // 1. Process inbound customer messages
        const messages = value?.messages
        if (messages && Array.isArray(messages)) {
          for (const msg of messages) {
            const senderPhone = msg.from
            const messageText = msg.text?.body || (msg.type !== 'text' ? `[${msg.type || 'Media'} message]` : '')
            const waMessageId = msg.id
            const timestamp = msg.timestamp
            const contextWaId = (msg as { context?: { id?: string } })?.context?.id

            if (senderPhone && messageText) {
              await processInboundWhatsAppMessage({
                senderPhone,
                messageText,
                waMessageId,
                timestamp,
                contextWaId,
                rawPayload: body as Record<string, unknown>,
              })
            }
          }
        }

        // 2. Process message delivery status updates (sent, delivered, read, failed)
        const statuses = value?.statuses
        if (statuses && Array.isArray(statuses)) {
          for (const st of statuses) {
            if (st.id && st.status) {
              await processWhatsAppStatusUpdate({
                providerMessageId: st.id,
                status: st.status,
                recipientPhone: st.recipient_id,
                timestamp: st.timestamp,
                errors: st.errors,
                rawPayload: body as Record<string, unknown>,
              })
            }
          }
        }
      }
    }

    // Acknowledge receipt to Meta immediately (200 OK)
    return NextResponse.json({ status: 'EVENT_RECEIVED' }, { status: 200 })
  } catch (err) {
    console.error('[WhatsApp Webhook] Processing error:', err)
    return NextResponse.json({ status: 'ERROR', error: (err as Error).message }, { status: 200 })
  }
}
