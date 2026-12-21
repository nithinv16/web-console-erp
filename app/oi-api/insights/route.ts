import { NextRequest } from 'next/server'
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime'
import { requireCompanyContext } from '@/lib/api/route-guard'

export const dynamic = 'force-dynamic'

// POST /oi-api/insights (kept off the /api prefix so it reaches Next.js in all environments)
/** Reject oversized prompts so an anonymous caller cannot drive Bedrock spend. */
const MAX_BODY_BYTES = 128 * 1024
const MAX_RULE_INSIGHTS = 50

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

  const instructions = [
    'You are a senior operations analyst for an FMCG distributor in India.',
    'You review the seller\'s own metrics (sales, credit and collections, customer visits, stock)',
    'and write a crisp morning briefing for the distributor owner.',
    'Only refer to numbers present in the input; if a metric is zero or null, say there is no data rather than guessing.',
    'Never invent schemes, competitors, staff names or market events. Use Indian currency shorthand (L = lakh, K = thousand).',
    'Structure: 2-3 sentence situation summary, then the 3 highest-impact actions for today.',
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
