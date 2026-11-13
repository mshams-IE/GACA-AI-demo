// Minimal OpenAI-compatible chat endpoint for local and e2e checks of the expert proxy.
// It calls one tool, then answers using the largest figure from that tool's output.
import http from 'node:http'

const port = Number(process.env.MOCK_LLM_PORT ?? 5199)

const pickTool = (q) =>
  /customer|connection|عملاء|مشترك/i.test(q) ? 'calculate_customer_impact' : /option|budget|خيار|ميزانية/i.test(q) ? 'evaluate_restoration_options' : 'get_incident_context'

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
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) return res.writeHead(404).end()
      if (req.headers.authorization !== 'Bearer mock-key') return res.writeHead(401).end()
      const { messages } = JSON.parse(raw)
      const user = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
      const tool = messages.filter((m) => m.role === 'tool').at(-1)
      if (!tool) {
        return send(res, [{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: pickTool(user), arguments: '{}' } }] } }] }])
      }
      const findings = tool.content.replace(/"evidence":\[[^\]]*\]/g, '')
      const nums = (findings.match(/\d{1,3}(?:,\d{3})+|\d{3,}/g) ?? []).map((n) => Number(n.replace(/,/g, ''))).sort((a, b) => b - a)
      const ar = /[\u0600-\u06FF]/.test(user)
      const text = ar
        ? `وفقا لنتائج الأدوات، الرقم الأبرز هو ${nums[0]?.toLocaleString('en-US') ?? '—'}. أوصي بمراجعة خيارات الاستعادة.`
        : `Based on the tool results, the headline figure is ${nums[0]?.toLocaleString('en-US') ?? '—'}. I recommend reviewing the restoration options next.`
      send(res, text.match(/.{1,6}/gsu).map((t) => ({ choices: [{ delta: { content: t } }] })))
    })
  })
  .listen(port, '127.0.0.1', () => console.log(`mock llm on ${port}`))
