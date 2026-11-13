/**
 * Digital Expert model proxy. Reads EXPERT_BASE_URL (OpenAI-compatible, e.g. a Cloudera AI
 * Inference endpoint ending in /v1), EXPERT_MODEL and EXPERT_API_KEY on the server only.
 * Tool calls are executed by the browser against the governed snapshot; this function never
 * sees or returns anything but chat messages.
 */

const MAX_MESSAGES = 40
const MAX_CHARS = 60_000
const ALLOWED_ROLES = new Set(['system', 'user', 'assistant', 'tool'])

const GUARD = [
  'Operate strictly as the Grid & Operations Digital Expert for an electricity utility executive workspace.',
  'Decline anything unrelated to grid operations, outages, substations, customer impact, restoration planning or how this solution works.',
  'Never claim to operate equipment, switch, dispatch crews or contact customers.',
].join(' ')

function config() {
  const base = (process.env.EXPERT_BASE_URL ?? '').replace(/\/+$/, '')
  const key = process.env.EXPERT_API_KEY ?? ''
  const model = process.env.EXPERT_MODEL ?? ''
  return { base, key, model, configured: !!(base && key && model) }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export async function GET(): Promise<Response> {
  const c = config()
  return json({ configured: c.configured, model: c.configured ? c.model : undefined })
}

interface Msg {
  role: string
  content: unknown
  tool_calls?: unknown
  tool_call_id?: unknown
}

export async function POST(request: Request): Promise<Response> {
  const c = config()
  if (!c.configured) return json({ error: 'Expert model is not configured' }, 503)
  let body: { messages?: Msg[]; tools?: unknown[]; stream?: boolean }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const messages = Array.isArray(body.messages) ? body.messages : []
  if (!messages.length || messages.length > MAX_MESSAGES) return json({ error: 'Invalid messages' }, 400)
  if (JSON.stringify(messages).length > MAX_CHARS) return json({ error: 'Request too large' }, 413)
  if (!messages.every((m) => m && ALLOWED_ROLES.has(m.role) && (typeof m.content === 'string' || m.content === null))) return json({ error: 'Invalid message' }, 400)
  const tools = Array.isArray(body.tools) ? body.tools.slice(0, 16) : undefined

  const upstream = await fetch(`${c.base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${c.key}` },
    body: JSON.stringify({
      model: c.model,
      messages: [{ role: 'system', content: GUARD }, ...messages.map((m) => ({ role: m.role, content: m.content, tool_calls: m.tool_calls, tool_call_id: m.tool_call_id }))],
      tools,
      tool_choice: tools?.length ? 'auto' : undefined,
      temperature: 0.2,
      max_tokens: 700,
      stream: body.stream !== false,
    }),
  }).catch(() => undefined)

  if (!upstream) return json({ error: 'Model endpoint unreachable' }, 502)
  if (!upstream.ok) return json({ error: `Model endpoint returned ${upstream.status}` }, 502)
  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'text/event-stream', 'cache-control': 'no-store' },
  })
}
