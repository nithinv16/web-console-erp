import { NextRequest } from 'next/server'
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime'
import { requireCompanyContext } from '@/lib/api/route-guard'

export const dynamic = 'force-dynamic'

// POST /oi-api/insights (kept off the /api prefix so it reaches Next.js in all environments)
/** Reject oversized prompts so an anonymous caller cannot drive Bedrock spend. */
const MAX_BODY_BYTES = 128 * 1024
const MAX_RULE_INSIGHTS = 50

/** Current time in India: a label like "Monday, 21 December 2026, 5:59 pm" and the part of day. */
function istNow(date = new Date()) {
  const label = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(date)
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24
  if (hour >= 5 && hour < 12) return { label, partOfDay: 'morning', actionsFor: 'give actions for today' }
  if (hour >= 12 && hour < 17) return { label, partOfDay: 'afternoon', actionsFor: 'give actions for the rest of today' }
  if (hour >= 17 && hour < 21) return { label, partOfDay: 'evening', actionsFor: 'say what to close out before the day ends and what to line up for tomorrow' }
  return { label, partOfDay: 'night', actionsFor: 'give actions for tomorrow' }
}

export async function POST(req: NextRequest) {
  // SECURITY: this route had no authentication, so anyone could invoke a paid
  // Bedrock model with arbitrary input. It now requires a company member.
  const auth = await requireCompanyContext()
  if (!auth.ok) return auth.response

  const rawBody = await req.text()

  if (rawBody.length > MAX_BODY_BYTES) {
    return Response.json(
      { error: 'Request body too large' },
      { status: 413 }
    )
  }

  let body: { metrics?: unknown; ruleInsights?: string[] }
  try {
    body = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || body.metrics === undefined) {
    return Response.json({ error: 'metrics is required' }, { status: 400 })
  }

  const ruleInsights = Array.isArray(body.ruleInsights)
    ? body.ruleInsights.filter((i): i is string => typeof i === 'string').slice(0, MAX_RULE_INSIGHTS)
    : []

  // BEDROCK_* first: AWS Amplify (production) does not allow variable names that start
  // with AWS_. The AWS_* names still work locally. The key belongs to the IAM user
  // seller-console-bedrock, which may only invoke Claude Sonnet 4.5.
  const accessKeyId = process.env.BEDROCK_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID
  const secretAccessKey = process.env.BEDROCK_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY
  const region = process.env.BEDROCK_REGION || process.env.AWS_REGION || 'us-east-1'

  if (!accessKeyId || !secretAccessKey) {
    return Response.json({
      aiAvailable: false,
      narrative: null,
      message: 'The AI briefing is not set up: BEDROCK_ACCESS_KEY_ID and BEDROCK_SECRET_ACCESS_KEY are missing on the server.'
    })
  }

  // Sellers are in India and the server runs in UTC: describe the moment in IST so the
  // briefing does not say "morning" at 6 pm.
  const now = istNow()

  const instructions = [
    'You are a senior operations analyst for an FMCG distributor in India.',
    'You review the seller\'s own metrics (sales, credit and collections, customer visits, stock)',
    'and write a crisp briefing for the distributor owner.',
    `It is now ${now.label} IST (${now.partOfDay}). Match that time of day: in the ${now.partOfDay}, ${now.actionsFor}.`,
    'Do not call it a "morning briefing" or use any greeting for a different time of day.',
    'Only refer to numbers present in the input; if a metric is zero or null, say there is no data rather than guessing.',
    'Amounts in the input are already in rupees (for example "₹3,000"): quote them exactly as given, never rescale or convert them to lakh or thousand.',
    'Never invent schemes, competitors, staff names, market events, holidays or reasons the data does not show; if the cause is unknown, say what to check.',
    'Structure: 2-3 sentence situation summary, then the 3 highest-impact actions, numbered 1. 2. 3.',
    'Plain text only: no Markdown, no asterisks, no # headings, no title line.',
    'Be direct and specific. No fluff, no disclaimers.'
  ].join(' ')

  try {
    const client = new BedrockRuntimeClient({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey
      }
    })

    // Claude Sonnet 4.5 through the US cross-region inference profile. Sonnet 4.5 has no
    // on-demand access by its bare model id, so the "us." profile id is the default.
    const modelId = process.env.BEDROCK_MODEL_ID || process.env.AWS_BEDROCK_MODEL_ID || 'us.anthropic.claude-sonnet-4-5-20250929-v1:0'

    const payload = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 1024,
      temperature: 0.5,
      system: instructions,
      messages: [
        {
          role: 'user',
          content: `Business metrics JSON:\n${JSON.stringify(body.metrics)}\n\nSystem-detected signals:\n${ruleInsights.join('\n')}`
        }
      ]
    }

    const command = new InvokeModelCommand({
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(payload)
    })

    const response = await client.send(command)
    const responseBody = JSON.parse(new TextDecoder().decode(response.body))
    const narrative = responseBody?.content?.[0]?.text || ''

    if (!narrative.trim()) {
      return Response.json({ aiAvailable: true, narrative: null, error: 'Model returned an empty narrative' }, { status: 502 })
    }

    return Response.json({ aiAvailable: true, narrative })
  } catch (err: any) {
    console.error('[OI Insights] Bedrock error:', err?.message || err)
    // Do not echo provider/internal error details to the caller.
    return Response.json(
      { aiAvailable: true, narrative: null, error: 'AI narrative generation failed' },
      { status: 502 }
    )
  }
}
