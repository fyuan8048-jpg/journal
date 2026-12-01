import React, { useState, useEffect, useCallback } from 'react';
import {
  Cloud,
  Search,
  RefreshCw,
  LogOut,
  Video,
  Image as ImageIcon,
  Plus,
  Check,
  Loader2,
  AlertTriangle,
  ExternalLink,
  Link2,
  ListPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { soundEngine } from '../audio/soundEngine';
import type { BackgroundPlaylistItem } from '../utils/countdown';
import { extractGoogleDriveId } from '../utils/mediaUrlParser';
import {
  type DriveMediaFile,
  DriveApiError,
  listDriveMedia,
  buildDriveStreamUrl,
  buildDriveSharedImageUrl,
  buildDriveSharedPreviewUrl,
  upgradeDriveThumbnail,
  formatFileSize,
  formatMediaDuration,
} from '../utils/googleDrive';

interface GoogleDriveMediaTabProps {
  activeUrl?: string;
  playlistItems: BackgroundPlaylistItem[];
  onApplyMedia: (item: BackgroundPlaylistItem) => void;
  onToggleInPlaylist: (item: BackgroundPlaylistItem) => void;
  onAddMultipleToPlaylist: (items: BackgroundPlaylistItem[]) => void;
  onShowToast: (msg: string) => void;
}

export const GoogleDriveMediaTab: React.FC<GoogleDriveMediaTabProps> = ({
  activeUrl,
  playlistItems,
  onApplyMedia,
  onToggleInPlaylist,
  onAddMultipleToPlaylist,
  onShowToast,
}) => {
  const {
    driveAccessToken,
    driveEmail,
    connectGoogleDrive,
    disconnectGoogleDrive,
    addCustomImage,
  } = useAuth();

  const [files, setFiles] = useState<DriveMediaFile[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [filter, setFilter] = useState<'all' | 'video' | 'image'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{
    message: string;
    code?: DriveApiError['code'];
  } | null>(null);

  // Direct Shared Link Fallback Form
  const [sharedLink, setSharedLink] = useState('');
  const [sharedLinkTitle, setSharedLinkTitle] = useState('');
  const [sharedLinkKind, setSharedLinkKind] = useState<'video' | 'image'>('video');

  const fetchFiles = useCallback(
    async (token: string, append = false, pageToken?: string) => {
      setIsLoading(true);
      setErrorInfo(null);
      try {
        const res = await listDriveMedia(token, {
          filter,
          searchQuery,
          pageToken,
          pageSize: 24,
        });
        setFiles((prev) => (append ? [...prev, ...res.files] : res.files));
        setNextPageToken(res.nextPageToken);
      } catch (err) {
        if (err instanceof DriveApiError) {
          setErrorInfo({ message: err.message, code: err.code });
        } else {
          setErrorInfo({
            message: err instanceof Error ? err.message : 'Failed to load Google Drive files.',
          });
        }
      } finally {
        setIsLoading(false);
      }
    },
    [filter, searchQuery]
  );

  useEffect(() => {
    if (driveAccessToken) {
      void fetchFiles(driveAccessToken, false);
    } else {
      setFiles([]);
      setNextPageToken(undefined);
    }
  }, [driveAccessToken, filter, fetchFiles]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setErrorInfo(null);
    soundEngine.playUiClick();
    const res = await connectGoogleDrive();
    setIsConnecting(false);
    if (!res.success || !res.accessToken) {
      setErrorInfo({ message: res.error || 'Could not connect Google Drive.' });
      return;
    }
    soundEngine.playSuccessCheck();
    onShowToast('✓ Google Drive connected for streaming!');
    void fetchFiles(res.accessToken, false);
  };

  const toPlaylistItem = (file: DriveMediaFile): BackgroundPlaylistItem => {
    const streamUrl = buildDriveStreamUrl(file.id, file.mimeType);
    const stableId = `gdrive_${file.id}`;
    return {
      id: `pl_${stableId}`,
      title: file.name,
      url: streamUrl,
      thumbnailUrl: file.thumbnailLink,
      sourceType: 'gdrive',
      customMediaId: stableId,
      driveFileId: file.id,
      driveMimeType: file.mimeType,
      isVideo: file.isVideo,
      isGoogleDrive: true,
    };
  };

  const handleApplyDriveFile = (file: DriveMediaFile) => {
    const streamUrl = buildDriveStreamUrl(file.id, file.mimeType);
    const stableId = `gdrive_${file.id}`;
    addCustomImage(
      {
        id: stableId,
        name: file.name,
        url: streamUrl,
        collectionName: 'Google Drive',
        isVideo: file.isVideo,
        isGoogleDrive: true,
        driveFileId: file.id,
        driveMimeType: file.mimeType,
        fileSizeBytes: file.sizeBytes,
        durationSec: file.durationMillis ? Math.round(file.durationMillis / 1000) : undefined,
        thumbnailDataUrl: file.thumbnailLink,
      },
      { skipApply: true }
    );
    onApplyMedia(toPlaylistItem(file));
    soundEngine.playSelect();
  };

  const handleToggleDriveFileInLoop = (file: DriveMediaFile) => {
    const stableId = `gdrive_${file.id}`;
    const streamUrl = buildDriveStreamUrl(file.id, file.mimeType);
    addCustomImage(
      {
        id: stableId,
        name: file.name,
        url: streamUrl,
        collectionName: 'Google Drive',
        isVideo: file.isVideo,
        isGoogleDrive: true,
        driveFileId: file.id,
        driveMimeType: file.mimeType,
        fileSizeBytes: file.sizeBytes,
        durationSec: file.durationMillis ? Math.round(file.durationMillis / 1000) : undefined,
        thumbnailDataUrl: file.thumbnailLink,
      },
      { skipApply: true }
    );
    onToggleInPlaylist(toPlaylistItem(file));
    soundEngine.playSelect();
  };

  const handleAddSharedDriveLink = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractGoogleDriveId(sharedLink);
    if (!id) {
      setErrorInfo({
        message: 'Paste a valid Google Drive file URL (e.g. https://drive.google.com/file/d/.../view)',
      });
      return;
    }

    const isVid = sharedLinkKind === 'video';
    // Use chunked Drive stream proxy if OAuth connected, otherwise shared image CDN or Drive preview iframe
    const url = driveAccessToken
      ? buildDriveStreamUrl(id, isVid ? 'video/mp4' : 'image/jpeg')
      : isVid
      ? buildDriveSharedPreviewUrl(id)
      : buildDriveSharedImageUrl(id);
    const title =
      sharedLinkTitle.trim() || (isVid ? `Drive Video (${id.slice(0, 6)})` : `Drive Photo (${id.slice(0, 6)})`);
    const stableId = `gdrive_${id}`;
    const thumb = upgradeDriveThumbnail(undefined, id);

    addCustomImage(
      {
        id: stableId,
        name: title,
        url,
        collectionName: 'Google Drive',
        isVideo: isVid,
        isGoogleDrive: true,
        driveFileId: id,
        driveMimeType: isVid ? 'video/mp4' : 'image/jpeg',
        thumbnailDataUrl: thumb,
      },
      { skipApply: true }
    );

    onApplyMedia({
      id: `pl_${stableId}`,
      title,
      url,
      thumbnailUrl: thumb,
      sourceType: 'gdrive',
      customMediaId: stableId,
      driveFileId: id,
      driveMimeType: isVid ? 'video/mp4' : 'image/jpeg',
      isVideo: isVid,
      isGoogleDrive: true,
    });

    setSharedLink('');
    setSharedLinkTitle('');
    setErrorInfo(null);
    soundEngine.playSelect();
    onShowToast(`✓ Google Drive ${isVid ? 'video' : 'photo'} applied!`);
  };

  return (
    <div className="space-y-6">
      {/* Connection Card */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-sky-950/40 via-neutral-900/70 to-emerald-950/35 border border-sky-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-sky-300 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-white">
              Google Drive 4K Media Streaming
            </h3>
            {driveAccessToken && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold uppercase">
                Connected
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            {driveAccessToken
              ? `Streaming from ${driveEmail || 'your Google Drive'} in lightweight HTTP Range chunks — supports multi-GB 4K videos and full-resolution photos with zero storage bloat.`
              : 'Connect your Google Drive to browse and stream large (GB-scale) videos and high-resolution photos cleanly into single backgrounds or multi-item loop playlists.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!driveAccessToken ? (
            <button
              type="button"
              onClick={handleConnect}
              disabled={isConnecting}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-100 text-black text-xs font-bold flex items-center gap-2 transition-all shadow-lg disabled:opacity-60"
            >
              {isConnecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Cloud className="w-4 h-4 text-sky-600" />
              )}
              <span>{isConnecting ? 'Connecting...' : 'Connect Google Drive'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void fetchFiles(driveAccessToken, false)}
                disabled={isLoading}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors"
                title="Refresh Google Drive files"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  void disconnectGoogleDrive();
                  onShowToast('Disconnected Google Drive session');
                }}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-neutral-300 hover:text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Diagnostic / Error Banner */}
      {errorInfo && (
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-400/35 text-xs text-amber-100 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <p className="font-bold text-amber-200">{errorInfo.message}</p>
              {errorInfo.code === 'api_disabled' && (
                <p className="text-amber-100/80 leading-relaxed">
                  Your Firebase Google project needs the <strong>Google Drive API</strong> enabled once in Google Cloud Console. Click below to enable it, wait ~30 seconds, then press Retry.
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            {errorInfo.code === 'api_disabled' && (
              <a
                href="https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=553151449502"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-black font-bold hover:bg-amber-300 transition-colors"
              >
                <span>Enable Drive API in Google Cloud</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={handleConnect}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 font-semibold"
            >
              {errorInfo.code === 'unauthorized' ? 'Reconnect Drive' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {/* Quick Shared Link Paste (Works with or without OAuth!) */}
      <form
        onSubmit={handleAddSharedDriveLink}
        className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-emerald-300" />
            <span className="text-xs font-bold text-white">
              Quick Paste Shared Google Drive Link
            </span>
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/50 border border-white/10 text-[11px]">
            <button
              type="button"
              onClick={() => setSharedLinkKind('video')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                sharedLinkKind === 'video' ? 'bg-violet-500 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              🎬 Video
            </button>
            <button
              type="button"
              onClick={() => setSharedLinkKind('image')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                sharedLinkKind === 'image' ? 'bg-emerald-500 text-black' : 'text-neutral-400 hover:text-white'
              }`}
            >
              🖼️ Photo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="url"
            value={sharedLink}
            onChange={(e) => setSharedLink(e.target.value)}
            placeholder="https://drive.google.com/file/d/.../view"
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-400"
          />
          <input
            type="text"
            value={sharedLinkTitle}
            onChange={(e) => setSharedLinkTitle(e.target.value)}
            placeholder="Label (optional)"
            className="px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-400"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] text-neutral-400">
            {driveAccessToken
              ? 'With Drive connected, pasted video links stream cleanly via chunked HTTP Range proxy.'
              : 'Make sure shared links are set to "Anyone with the link can view".'}
          </p>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-colors shrink-0"
          >
            Apply Drive Link
          </button>
        </div>
      </form>

      {/* Connected Google Drive Browser */}
      {driveAccessToken && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Search Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchFiles(driveAccessToken, false);
              }}
              className="relative flex-1 min-w-[200px]"
            >
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search filenames in Google Drive..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-sky-400"
              />
            </form>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Media' },
                  { id: 'video', label: '🎬 Videos' },
                  { id: 'image', label: '🖼️ Photos' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    filter === chip.id
                      ? 'bg-sky-400 text-black font-bold'
                      : 'bg-white/5 text-neutral-300 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {chip.label}
                </button>
              ))}

              {files.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const items = files.map((f) => {
                      const stableId = `gdrive_${f.id}`;
                      addCustomImage(
                        {
                          id: stableId,
                          name: f.name,
                          url: buildDriveStreamUrl(f.id, f.mimeType),
                          collectionName: 'Google Drive',
                          isVideo: f.isVideo,
                          isGoogleDrive: true,
                          driveFileId: f.id,
                          driveMimeType: f.mimeType,
                          fileSizeBytes: f.sizeBytes,
                          thumbnailDataUrl: f.thumbnailLink,
                        },
                        { skipApply: true }
                      );
                      return toPlaylistItem(f);
                    });
                    onAddMultipleToPlaylist(items);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/40 text-violet-100 text-xs font-bold transition-colors"
                  title="Add all loaded Drive items into your Loop Playlist"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Add All to Loop</span>
                </button>
              )}
            </div>
          </div>

          {isLoading && files.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-neutral-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
              <span className="text-xs">Scanning your Google Drive media...</span>
            </div>
          ) : files.length === 0 ? (
            <div className="py-10 text-center text-neutral-500 border border-dashed border-white/10 rounded-2xl text-xs">
              No matching videos or photos found in Google Drive.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {files.map((file) => {
                const streamUrl = buildDriveStreamUrl(file.id, file.mimeType);
                const isActive =
                  activeUrl === streamUrl ||
                  Boolean(activeUrl && activeUrl.includes(`fileId=${encodeURIComponent(file.id)}`));
                const queueIdx = playlistItems.findIndex(
                  (p) => p.driveFileId === file.id || p.customMediaId === `gdrive_${file.id}`
                );
                const inLoop = queueIdx >= 0;
                const resTag =
                  file.width && file.width >= 3800
                    ? '4K'
                    : file.width && file.width >= 1900
                    ? '1080p'
                    : null;

                return (
                  <div
                    key={file.id}
                    onClick={() => handleApplyDriveFile(file)}
                    onMouseEnter={() => soundEngine.playUiHover()}
                    className={`group relative h-44 rounded-2xl overflow-hidden border cursor-pointer transition-all hover:scale-[1.015] bg-neutral-900 ${
                      isActive
                        ? 'border-emerald-500 ring-2 ring-emerald-500 shadow-[0_0_20px_rgba(0,255,136,0.35)]'
                        : 'border-white/10 hover:border-sky-400/50'
                    }`}
                  >
                    {file.thumbnailLink ? (
                      <img
                        src={file.thumbnailLink}
                        alt={file.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-600">
                        {file.isVideo ? <Video className="w-8 h-8" /> : <ImageIcon className="w-8 h-8" />}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent" />

                    {/* Media Badges */}
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase flex items-center gap-1 ${
                          file.isVideo ? 'bg-violet-600/90 text-white' : 'bg-sky-600/90 text-white'
                        }`}
                      >
                        {file.isVideo ? '🎬 Video' : '🖼️ Photo'}
                      </span>
                      {resTag && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-black text-[9px] font-black">
                          {resTag}
                        </span>
                      )}
                      {file.durationMillis && (
                        <span className="px-1.5 py-0.5 rounded-md bg-black/75 text-neutral-200 text-[10px] font-mono">
                          {formatMediaDuration(file.durationMillis)}
                        </span>
                      )}
                    </div>

                    {/* Loop Multi-Select Toggle */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleDriveFileInLoop(file);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 transition-all shadow-md ${
                          inLoop
                            ? 'bg-violet-600 text-white shadow-[0_0_12px_rgba(124,58,237,0.7)]'
                            : 'bg-black/75 hover:bg-violet-600 text-white border border-white/15'
                        }`}
                        title={inLoop ? 'Remove from Loop Playlist' : 'Add to Multi-Background Loop Playlist'}
                      >
                        {inLoop ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        <span>{inLoop ? `In Loop #${queueIdx + 1}` : '+ Loop'}</span>
                      </button>
                    </div>

                    <div className="absolute bottom-2.5 left-3 right-3 pointer-events-none">
                      <p className="text-xs font-bold text-white truncate drop-shadow">{file.name}</p>
                      <div className="flex items-center justify-between text-[10px] text-neutral-300 mt-0.5">
                        <span>{formatFileSize(file.sizeBytes) || 'Google Drive'}</span>
                        {isActive && <span className="text-emerald-300 font-bold">● Active</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {nextPageToken && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void fetchFiles(driveAccessToken, true, nextPageToken)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-50"
              >
                {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Load More Drive Media</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
