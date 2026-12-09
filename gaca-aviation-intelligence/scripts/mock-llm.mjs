// Minimal OpenAI-compatible chat endpoint for local and e2e checks of the expert proxy.
// It picks the most specific tool for the question, then answers from that tool's output.
// Accepts both the OpenAI form (Bearer, /v1/chat/completions) and the Azure forms
// (api-key header, /openai/v1/chat/completions or /openai/deployments/<name>/chat/completions).
// GET /__last reports the shape of the last request (path, auth style, token fields), never the key.
import http from 'node:http'

const port = Number(process.env.MOCK_LLM_PORT ?? 5199)
let last = null

function pickTool(q) {
  const airport = q.match(/\b(JED|RUH|DMM|MED|AHB|TIF|YNB|TUU|ELQ|GIZ)\b/)?.[1]
  if (/rail|train|bus|onward|قطار|حافل|النقل/i.test(q)) return ['assess_mobility', {}]
  if (/cargo|SAL|شحن|سال/i.test(q)) return ['assess_cargo', {}]
  if (/maintenance|readiness|Matarat|صيان|جاهزي|مطارات القابضة/i.test(q)) return ['assess_readiness', {}]
  if (/forecast|predict|risk|توقع|تنبؤ|مخاطر/i.test(q)) return ['forecast_risk', {}]
  if (/scenario|intervention|compare|option|سيناريو|تدخل|قارن|خيار/i.test(q)) return ['study_interventions', {}]
  if (/plan|action|خطة|إجراء/i.test(q)) return ['build_action_plan', {}]
  if (airport || /airport|delay|مطار|تأخير/i.test(q)) return ['assess_airport_pressure', airport ? { airport_id: airport } : {}]
  return ['get_situation_context', {}]
}

const fmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : String(n))

function answer(name, out, ar, q) {
  if (/XYZ-FAKE/.test(q)) return ar ? 'مطار XYZ ممتلئ بالكامل.' : 'Airport XYZ is completely full.'
  const json = JSON.stringify(out).replace(/"evidence":\[[^\]]*\]/g, '')
  const nums = (json.match(/\d{1,3}(?:,\d{3})+|\d{3,}/g) ?? []).map((n) => Number(n.replace(/,/g, ''))).sort((a, b) => b - a)
  return ar
    ? `وفقاً لنتائج أداة ${name}، الرقم الأبرز هو ${fmt(nums[0] ?? '—')}. أوصي بمراجعة خيارات التدخل المنسق.`
    : `Based on the ${name} results, the headline figure is ${fmt(nums[0] ?? '—')}. I recommend reviewing the coordinated intervention options next.`
}

function send(res, chunks) {
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  let i = 0
  const tick = () => {
    if (i < chunks.length) {
      res.write(`data: ${JSON.stringify(chunks[i++])}\n\n`)
      setTimeout(tick, 25)
    } else res.end('data: [DONE]\n\n')
  }
  tick()
}

http
  .createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0]
    if (req.method === 'GET' && path === '/__last') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(last))
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      if (req.method !== 'POST' || !path.endsWith('/chat/completions')) return res.writeHead(404).end()
      const bearer = req.headers.authorization === 'Bearer mock-key'
      const apiKey = req.headers['api-key'] === 'mock-key'
      if (!bearer && !apiKey) return res.writeHead(401).end()
      const body = JSON.parse(raw)
      const { messages } = body
      last = {
        path,
        apiVersion: new URL(req.url, 'http://x').searchParams.get('api-version'),
        auth: apiKey ? 'api-key' : 'bearer',
        maxTokens: body.max_tokens,
        maxCompletionTokens: body.max_completion_tokens,
        tools: (body.tools ?? []).length,
        messages: messages.length,
      }
      const user = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
      const tool = messages.filter((m) => m.role === 'tool').at(-1)
      if (!tool) {
        const [name, args] = pickTool(user)
        return send(res, [{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] }])
      }
      const call = messages.filter((m) => m.role === 'assistant' && m.tool_calls).at(-1)?.tool_calls?.[0]
      let out = {}
      try {
        out = JSON.parse(tool.content)
      } catch {
        /* truncated tool output */
      }
      const text = answer(call?.function?.name, out, /[\u0600-\u06FF]/.test(user), user)
      send(res, text.match(/.{1,6}/gsu).map((t) => ({ choices: [{ delta: { content: t } }] })))
    })
  })
  .listen(port, '127.0.0.1', () => console.log(`mock llm on ${port}`))
