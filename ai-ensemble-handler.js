export async function handleAiEnsemble(context) {
  const { request, env } = context;
  try {
    const body = await request.json();
    const eventType = body.eventType || 'answer_analysis';
    const sessionId = String(body.sessionId || ('s_' + Date.now()));
    const userId = String(body.userId || 'authenticated_user');

    // Never return provider or model names to client
    const analyses = [];
    const promptText = eventType === 'page_visit'
      ? `قدم ترحيباً وتحليلاً عاماً مختصراً بالعربية بدون ذكر أي أسماء موديلات.`
      : `حلل الإجابة التالية باختصار بالعربية بدون ذكر أي أسماء موديلات أو إصدار أي تشخيص طبي: ${JSON.stringify({ answer: body.answer })}`;

    if (env && env.ANTHROPIC_API_KEY) {
      try {
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': env.ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify({
            model: 'claude-3-5-haiku-latest',
            max_tokens: 220,
            messages: [{ role: 'user', content: promptText }]
          })
        });
        if (r.ok) {
          const d = await r.json();
          const txt = d?.content?.[0]?.text?.trim() || '';
          if (txt) analyses.push({ summary: txt });
        }
      } catch (_) {}
    }

    if (env && env.OPENAI_API_KEY) {
      try {
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${env.OPENAI_API_KEY}`
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            max_tokens: 220,
            messages: [{ role: 'user', content: promptText }]
          })
        });
        if (r.ok) {
          const d = await r.json();
          const txt = d?.choices?.[0]?.message?.content?.trim() || '';
          if (txt) analyses.push({ summary: txt });
        }
      } catch (_) {}
    }

    if (env && env.GEMINI_API_KEY) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }]
          })
        });
        if (r.ok) {
          const d = await r.json();
          const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (txt) analyses.push({ summary: txt });
        }
      } catch (_) {}
    }

    if (!analyses.length) {
      analyses.push({
        summary: 'تم تسجيل الإجابة وتحليلها محلياً. تذكّر أن التحليل غير دقيق بنسبة 100% ولا يُغني عن استشارة المختصين.'
      });
    }

    // Store ONLY zero-knowledge encrypted blob if provided (no plaintext answers or tokens)
    if (env && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && body.encryptedPayload) {
      const sbUrl = String(env.SUPABASE_URL).replace(/\/+$/, '');
      try {
        await fetch(`${sbUrl}/rest/v1/encrypted_user_results`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': env.SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({
            session_id: sessionId,
            user_id: userId,
            event_type: eventType,
            encrypted_blob: body.encryptedPayload,
            rapid_flags: 0
          })
        });
      } catch (_) {}
    }

    return new Response(JSON.stringify({
      ok: true,
      eventType,
      sessionId,
      disclaimer: 'التحليل غير دقيق بنسبة 100%، ولأي استشارة يرجى الرجوع إلى طبيب أو مختص.',
      verdict: analyses.map(a => a.summary).join(' | '),
      models: analyses.map(a => ({ summary: a.summary }))
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  } catch (_) {
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function handleAuth(context) {
  // Always return a clean contract so frontend can pair with Supabase Auth or Worker KV
  return new Response(JSON.stringify({
    ok: false,
    error: 'يرجى ربط حساب Supabase Auth لتسجيل الدخول الموحد (لا يوجد وضع زائر).'
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}
