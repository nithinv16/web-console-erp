import { NextRequest } from 'next/server'
import { getOpenAIClient } from '@/lib/openai-client'

export const dynamic = 'force-dynamic'

// POST /oi-api/insights  (kept off the /api prefix so it reaches Next.js in all environments)
export async function POST(req: NextRequest) {
  let body: { metrics?: unknown; ruleInsights?: string[] }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const openai = getOpenAIClient()
  if (!openai) {
    return Response.json({
      aiAvailable: false,
      narrative: null,
      message: 'Set OPENAI_API_KEY in .env.local to enable the AI narrative. Rule-based insights remain active.'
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
    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      instructions,
      input: `Business metrics JSON:\n${JSON.stringify(body.metrics)}\n\nSystem-detected signals:\n${(body.ruleInsights || []).join('\n')}`
    })
    const narrative = (response as any).output_text || ''
    if (!narrative.trim()) {
      return Response.json({ aiAvailable: true, narrative: null, error: 'Model returned an empty narrative' }, { status: 502 })
    }
    return Response.json({ aiAvailable: true, narrative })
  } catch (err: any) {
    console.error('[OI Insights] OpenAI error:', err?.message || err)
    return Response.json({ aiAvailable: true, narrative: null, error: 'AI narrative failed — check your OpenAI key/quota.' }, { status: 502 })
  }
}
