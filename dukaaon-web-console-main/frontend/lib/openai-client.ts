import OpenAI from 'openai'

let cachedClient: OpenAI | null = null
let checked = false

export function getOpenAIClient(): OpenAI | null {
  if (checked) return cachedClient
  checked = true
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey || apiKey.trim().length === 0) {
    console.warn('[OpenAI] OPENAI_API_KEY missing; AI narrative disabled, rule-based insights active.')
    cachedClient = null
    return null
  }
  cachedClient = new OpenAI({ apiKey })
  return cachedClient
}
