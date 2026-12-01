import type { IncomingMessage, ServerResponse } from 'node:http';

interface RequestWithOptionalBody extends IncomingMessage {
  body?: unknown;
}

async function readJsonBody(req: RequestWithOptionalBody): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    if (chunks.reduce((sum, b) => sum + b.length, 0) > 16 * 1024) break;
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const method = (req.method || 'GET').toUpperCase();
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '');
  const isHttps = forwardedProto.includes('https');
  const secureFlag = isHttps ? '; Secure' : '';

  if (method === 'DELETE') {
    res.setHeader(
      'Set-Cookie',
      `gdrive_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`
    );
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'POST') {
    const body = await readJsonBody(req as RequestWithOptionalBody);
    const token = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    if (!token || token.length < 16 || token.length > 4096 || /[\r\n;]/.test(token)) {
      sendJson(res, 400, { error: 'Invalid Google Drive access token' });
      return;
    }

    res.setHeader(
      'Set-Cookie',
      `gdrive_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3500${secureFlag}`
    );
    sendJson(res, 200, { ok: true });
    return;
  }

  res.setHeader('Allow', 'POST, DELETE');
  sendJson(res, 405, { error: 'Method not allowed' });
}
