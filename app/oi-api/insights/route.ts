// @ts-nocheck
import { NextRequest } from 'next/server'
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime'

export const dynamic = 'force-dynamic'

// POST /oi-api/insights (kept off the /api prefix so it reaches Next.js in all environments)
export async function POST(req: NextRequest) {
  let body: { metrics?: unknown; ruleInsights?: string[] }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const accessKeyId = process.env.AWS_ACCESS_KEY_ID
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY
  const region = process.env.AWS_REGION || 'us-east-1'

  if (!accessKeyId || !secretAccessKey) {
    return Response.json({
      aiAvailable: false,
      narrative: null,
      message: 'Set AWS credentials (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) in .env.local to enable the AWS Bedrock AI narrative.'
    })
  }

  const instructions = [
    'You are a senior operations analyst for an FMCG distributor in India.',
    'You review cross-module metrics (sales, credit, collections, field force, stock, schemes, market signals)',
    'and write a crisp morning briefing for the distributor owner.',
    'Only refer to numbers present in the input. Use Indian currency shorthand (L = lakh, K = thousand).',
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

    // Claude Sonnet 4.5 model ID on AWS Bedrock
    const modelId = process.env.AWS_BEDROCK_MODEL_ID || 'anthropic.claude-sonnet-4-5-20250929-v1:0'

    const payload = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 1024,
      temperature: 0.5,
      system: instructions,
      messages: [
        {
          role: 'user',
          content: `Business metrics JSON:\n${JSON.stringify(body.metrics)}\n\nSystem-detected signals:\n${(body.ruleInsights || []).join('\n')}`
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
    return Response.json({ aiAvailable: true, narrative: null, error: `AWS Bedrock AI failed: ${err?.message || err}` }, { status: 502 })
  }
}
