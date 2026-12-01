export interface DriveMediaFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  thumbnailLink?: string;
  modifiedTime?: string;
  durationMillis?: number;
  width?: number;
  height?: number;
  isVideo: boolean;
  isImage: boolean;
}

export interface DriveListResult {
  files: DriveMediaFile[];
  nextPageToken?: string;
}

export interface StoredDriveSession {
  accessToken: string;
  expiresAt: number;
  email?: string;
}

export class DriveApiError extends Error {
  public readonly status: number;
  public readonly code: 'unauthorized' | 'api_disabled' | 'forbidden' | 'network' | 'unknown';

  constructor(
    message: string,
    status: number,
    code: 'unauthorized' | 'api_disabled' | 'forbidden' | 'network' | 'unknown'
  ) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const DRIVE_SESSION_STORAGE_KEY = 'journal_gdrive_session_v1';

export function buildDriveStreamUrl(fileId: string, mimeType?: string): string {
  const mime = mimeType ? `&mimeType=${encodeURIComponent(mimeType)}` : '';
  return `/api/gdrive-stream?fileId=${encodeURIComponent(fileId)}${mime}`;
}

export function buildDriveSharedImageUrl(fileId: string): string {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w2048`;
}

export function buildDriveSharedPreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function upgradeDriveThumbnail(thumbnailLink?: string, fileId?: string): string | undefined {
  if (thumbnailLink) {
    return thumbnailLink.replace(/=s\d+.*$/i, '=w1200');
  }
  if (fileId) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1200`;
  }
  return undefined;
}

export async function syncDriveProxySession(
  accessToken: string,
  expiresInSec = 3500,
  email?: string
): Promise<void> {
  const session: StoredDriveSession = {
    accessToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    email,
  };
  try {
    sessionStorage.setItem(DRIVE_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {}

  try {
    await fetch('/api/gdrive-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken }),
    });
  } catch {}
}

export function loadStoredDriveSession(): StoredDriveSession | null {
  try {
    const raw = sessionStorage.getItem(DRIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDriveSession;
    if (!parsed?.accessToken || Date.now() >= (parsed.expiresAt || 0) - 60_000) {
      sessionStorage.removeItem(DRIVE_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function clearStoredDriveSession(): Promise<void> {
  try {
    sessionStorage.removeItem(DRIVE_SESSION_STORAGE_KEY);
  } catch {}
  try {
    await fetch('/api/gdrive-session', { method: 'DELETE' });
  } catch {}
}

export async function listDriveMedia(
  accessToken: string,
  options: {
    filter?: 'all' | 'video' | 'image';
    searchQuery?: string;
    pageToken?: string;
    pageSize?: number;
  } = {}
): Promise<DriveListResult> {
  const { filter = 'all', searchQuery = '', pageToken, pageSize = 24 } = options;

  const mimeClause =
    filter === 'video'
      ? "mimeType contains 'video/'"
      : filter === 'image'
      ? "mimeType contains 'image/'"
      : "(mimeType contains 'video/' or mimeType contains 'image/')";

  const cleanSearch = searchQuery.trim().replace(/['\\]/g, '');
  const qParts = ['trashed = false', mimeClause];
  if (cleanSearch) {
    qParts.push(`name contains '${cleanSearch}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: String(pageSize),
    orderBy: 'modifiedTime desc',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    fields:
      'nextPageToken,files(id,name,mimeType,size,thumbnailLink,modifiedTime,videoMediaMetadata,imageMediaMetadata)',
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  let res: Response;
  try {
    res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    throw new DriveApiError(
      'Network error while reaching Google Drive. Check your connection.',
      0,
      'network'
    );
  }

  if (!res.ok) {
    let reason = '';
    let message = `Google Drive request failed (${res.status})`;
    try {
      const errJson = await res.json();
      message = errJson?.error?.message || message;
      reason = errJson?.error?.errors?.[0]?.reason || '';
    } catch {}

    if (res.status === 401) {
      throw new DriveApiError(
        'Google Drive authorization expired. Reconnect Google Drive to continue.',
        401,
        'unauthorized'
      );
    }
    if (reason === 'accessNotConfigured' || message.includes('Drive API has not been used')) {
      throw new DriveApiError(
        'Google Drive API is not enabled on the Google Cloud project yet.',
        403,
        'api_disabled'
      );
    }
    if (res.status === 403) {
      throw new DriveApiError(
        message || 'Google Drive read permission is needed to list files.',
        403,
        'forbidden'
      );
    }
    throw new DriveApiError(message, res.status, 'unknown');
  }

  const data = (await res.json()) as {
    nextPageToken?: string;
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      thumbnailLink?: string;
      modifiedTime?: string;
      videoMediaMetadata?: { width?: number; height?: number; durationMillis?: string };
      imageMediaMetadata?: { width?: number; height?: number };
    }>;
  };

  const files: DriveMediaFile[] = (data.files || []).map((f) => {
    const isVideo = f.mimeType?.startsWith('video/') ?? false;
    const isImage = f.mimeType?.startsWith('image/') ?? false;
    const width = f.videoMediaMetadata?.width ?? f.imageMediaMetadata?.width;
    const height = f.videoMediaMetadata?.height ?? f.imageMediaMetadata?.height;
    const durationMillis = f.videoMediaMetadata?.durationMillis
      ? Number.parseInt(f.videoMediaMetadata.durationMillis, 10)
      : undefined;
    const sizeBytes = f.size ? Number.parseInt(f.size, 10) : undefined;

    return {
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : undefined,
      thumbnailLink: upgradeDriveThumbnail(f.thumbnailLink, f.id),
      modifiedTime: f.modifiedTime,
      durationMillis: Number.isFinite(durationMillis) ? durationMillis : undefined,
      width,
      height,
      isVideo,
      isImage,
    };
  });

  return {
    files,
    nextPageToken: data.nextPageToken,
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatMediaDuration(ms?: number): string {
  if (!ms || ms <= 0) return '';
  const totalSec = Math.round(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}
