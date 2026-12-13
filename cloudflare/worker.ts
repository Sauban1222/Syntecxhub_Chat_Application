interface WorkerEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  BACKEND_URL?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const isApiOrSocket =
      url.pathname === '/api' ||
      url.pathname.startsWith('/api/') ||
      url.pathname === '/socket.io' ||
      url.pathname.startsWith('/socket.io/');

    if (!isApiOrSocket) {
      return env.ASSETS.fetch(request);
    }

    const backendOrigin = (env.BACKEND_URL || '').trim().replace(/\/$/, '');
    if (!backendOrigin) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'BACKEND_NOT_CONFIGURED',
          message:
            'Backend API server is not configured on Cloudflare Workers. Set BACKEND_URL in Cloudflare Worker Variables to your deployed Node.js backend URL (or set VITE_API_URL at build time).',
        }),
        {
          status: 503,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
    }

    const targetUrl = `${backendOrigin}${url.pathname}${url.search}`;
    const headers = new Headers(request.headers);
    headers.set('X-Forwarded-Host', url.host);
    headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''));

    const init: RequestInit & { duplex?: 'half' } = {
      method: request.method,
      headers,
      redirect: 'manual',
    };

    if (request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
      init.body = request.body;
      init.duplex = 'half';
    }

    return fetch(targetUrl, init);
  },
};
