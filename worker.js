import { handleAiEnsemble, handleAuth } from './ai-ensemble-handler.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai-ensemble' || url.pathname === '/api/claude-analyze') {
      if (request.method === 'POST') return handleAiEnsemble({ request, env });
      return new Response('Method Not Allowed', { status: 405 });
    }
    if (url.pathname === '/api/auth') {
      if (request.method === 'POST') return handleAuth({ request, env });
      return new Response('Method Not Allowed', { status: 405 });
    }
    if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const resp = await env.ASSETS.fetch(request);
      const next = new Response(resp.body, resp);
      next.headers.set('X-Frame-Options', 'DENY');
      next.headers.set('X-Content-Type-Options', 'nosniff');
      next.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      return next;
    }
    return new Response('Not Found', { status: 404 });
  }
};
