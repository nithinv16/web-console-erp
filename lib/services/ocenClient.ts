import axios from 'axios'
import https from 'https'
import fs from 'fs'

const baseUrl = process.env.OCEN_BASE_URL || ''
const authUrl = process.env.OCEN_AUTH_URL || ''
const clientId = process.env.OCEN_CLIENT_ID || ''
const clientSecret = process.env.OCEN_CLIENT_SECRET || ''

const certPath = process.env.OCEN_MTLS_CERT_PATH || ''
const keyPath = process.env.OCEN_MTLS_KEY_PATH || ''
const caPath = process.env.OCEN_MTLS_CA_PATH || ''

const buildAgent = () => {
  try {
    if (certPath && keyPath && caPath && fs.existsSync(certPath) && fs.existsSync(keyPath) && fs.existsSync(caPath)) {
      const cert = fs.readFileSync(certPath)
      const key = fs.readFileSync(keyPath)
      const ca = fs.readFileSync(caPath)
      return new https.Agent({ cert, key, ca, rejectUnauthorized: true })
    }
    return undefined
  } catch {
    return undefined
  }
}

export const getToken = async (): Promise<string> => {
  if (!authUrl || !clientId || !clientSecret) {
    throw new Error('Missing OCEN auth configuration')
  }
  const res = await axios.post(authUrl, new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials'
  }), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
  return res.data.access_token
}

/**
 * Submit a loan application to the OCEN gateway.
 *
 * The payload's `callbackUrl` (set by app/api/ocen/applications/route.ts) points the
 * lender at /api/ocen/webhooks/application-status (and application-offer). Those
 * callbacks are authenticated ONLY by a shared secret: the lender must send header
 * `x-ocen-webhook-secret: <OCEN_WEBHOOK_SECRET>` on every callback, otherwise the
 * endpoints answer 401 (or 503 while OCEN_WEBHOOK_SECRET is unset). See
 * app/api/ocen/_lib/webhook-auth.ts. Share the secret with the lender out of band;
 * it is never included in this request. This module does not send webhooks itself.
 */
export const submitApplication = async (payload: any): Promise<any> => {
  if (!baseUrl) {
    throw new Error('Missing OCEN base URL')
  }
  const token = await getToken()
  const agent = buildAgent()
  const res = await axios.post(`${baseUrl}/ocen/v4/applications`, payload, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    httpsAgent: agent
  })
  return res.data
}

