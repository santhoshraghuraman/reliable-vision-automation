# Reliable Vision — n8n Automation Architecture

This directory contains the automation workflow blueprints for connecting **Reliable Vision CRM** with **n8n** and **WhatsApp Cloud API** in **TEST MODE**.

---

## 1. Safety & TEST MODE Rules

> [!IMPORTANT]
> **Safety Guard**: The automation pipeline operates strictly in **TEST MODE**.
> - Real leads in the CRM (all 668 imported leads) are protected and will never receive live messages.
> - All outbound dispatch calls are locked to the configured `WHATSAPP_TEST_PHONE_NUMBER`.
> - If an outbound message targets any phone number other than the test number, the server API rejects it with HTTP 403.

---

## 2. Architecture Diagram

```mermaid
graph TD
    A["Lead Qualified (HOT/WARM)"] --> B["n8n Webhook / Poll"]
    B --> C["Fetch Lead Data from CRM"]
    C --> D{"TEST MODE Active?"}
    D -- Yes --> E["Set Target = WHATSAPP_TEST_PHONE_NUMBER"]
    D -- No --> F["Blocked (Milestone 4 Test Mode)"]
    E --> G["CRM AI Pitch Generation API"]
    G --> H["Human / Test Review Gate"]
    H --> I["WhatsApp Cloud API Dispatch"]
    I --> J["Log to Supabase (audit_logs & messages)"]
    
    K["Inbound WhatsApp Customer Reply"] --> L["Meta Webhook / n8n Webhook"]
    L --> M["CRM Inbound Webhook API (/api/whatsapp/webhook)"]
    M --> N["Match Lead by Phone Number"]
    N --> O["Update Conversation & Messages"]
    O --> P["Record Audit Log & Update last_replied_at"]
```

---

## 3. Workflow Import Steps

1. In your n8n dashboard, click **Add Workflow** ➔ **Import from File...**
2. Select [`reliable_vision_whatsapp_workflow.json`](./reliable_vision_whatsapp_workflow.json).
3. Set your environment variables in n8n:
   - `CRM_BASE_URL`: your CRM production URL
   - `N8N_API_SECRET`: the same unique 32+ character secret configured in Vercel. Store it in n8n credentials/environment settings; never paste it into workflow JSON.
   - `TEST_MODE`: `true`
   - `WHATSAPP_TEST_PHONE_NUMBER`: your dedicated test number
4. Configure the same `N8N_API_SECRET` in Vercel as a server-side secret.
5. Import and review the workflow, then activate it only after the test destination and TEST MODE checks are confirmed.

---

## 4. Webhook URLs in Reliable Vision CRM

- **Outbound Test Trigger:** `POST /api/automation/send`
- **AI Pitch Generator:** `POST /api/automation/test-message`
- **Inbound WhatsApp Webhook:** configure Meta to call `POST https://your-crm-domain/api/whatsapp/webhook` directly. The CRM validates Meta's `x-hub-signature-256`; do not relay inbound messages through the public n8n webhook.
- **Meta Verification Handshake:** `GET /api/whatsapp/webhook`


## Inbound webhook security

Configure the Meta WhatsApp Cloud API callback URL to point directly to the CRM's `/api/whatsapp/webhook` endpoint. Set the same Meta App Secret in Vercel as `WHATSAPP_APP_SECRET` and the verification token as `WHATSAPP_VERIFY_TOKEN`. Meta POST requests must carry a valid `x-hub-signature-256` HMAC. The n8n workflow intentionally contains no public inbound relay node.
