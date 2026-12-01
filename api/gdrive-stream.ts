import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

const MAX_RANGE_CHUNK_BYTES = 3 * 1024 * 1024; // 3 MB per Range chunk for reliable large 4K streaming

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function buildBoundedRangeHeader(rangeHeader: string | undefined): string | undefined {
  if (!rangeHeader) return undefined;
  const match = rangeHeader.trim().match(/^bytes=(\d+)-(\d*)$/i);
  if (!match) return rangeHeader;
  const start = Number.parseInt(match[1], 10);
  if (!Number.isFinite(start) || start < 0) return rangeHeader;
  const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : undefined;
  const boundedEnd =
    requestedEnd !== undefined && Number.isFinite(requestedEnd) && requestedEnd >= start
      ? Math.min(requestedEnd, start + MAX_RANGE_CHUNK_BYTES - 1)
      : start + MAX_RANGE_CHUNK_BYTES - 1;
  return `bytes=${start}-${boundedEnd}`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.statusCode = 405;
    res.end('Method not allowed');
    return;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const fileId = (parsedUrl.searchParams.get('fileId') || '').trim();
  const mimeHint = (parsedUrl.searchParams.get('mimeType') || '').trim();

  if (!/^[a-zA-Z0-9_-]{8,140}$/.test(fileId)) {
    res.statusCode = 400;
    res.end('Invalid Google Drive fileId');
    return;
  }

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerFromHeader = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const token = parseCookieValue(req.headers.cookie, 'gdrive_token') || bearerFromHeader;

  if (!token) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Google Drive session cookie missing or expired' }));
    return;
  }

  const boundedRange = buildBoundedRangeHeader(
    typeof req.headers.range === 'string' ? req.headers.range : undefined
  );
  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
    const upstreamHeaders: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (boundedRange) {
      upstreamHeaders.Range = boundedRange;
    }

    const upstreamRes = await fetch(driveUrl, {
      method,
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });

    const contentType = upstreamRes.headers.get('content-type') || mimeHint || 'application/octet-stream';
    const contentLength = upstreamRes.headers.get('content-length');
    const contentRange = upstreamRes.headers.get('content-range');

    res.statusCode = upstreamRes.status;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (method === 'HEAD' || !upstreamRes.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstreamRes.body as unknown as WebReadableStream<Uint8Array>);
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return;
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Failed to proxy Google Drive media stream' }));
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
