import React, { useState, useEffect } from 'react';
import {
  X,
  Image as ImageIcon,
  Upload,
  Trash2,
  Check,
  Sparkles,
  SlidersHorizontal,
  Search,
  Globe,
  RefreshCw,
  Clock,
  Plus,
  Loader2,
  Bookmark,
  BookmarkCheck,
  Cloud,
  Repeat,
  HardDrive,
  ListPlus,
} from 'lucide-react';
import { CURATED_BACKGROUNDS, type BackgroundItem, type UserInterest, getDailyBackground } from '../data/curatedBackgrounds';
import { useAuth, type UserCustomImage } from '../context/AuthContext';
import { soundEngine } from '../audio/soundEngine';
import { fetchArtworksForCountdown, fetchArtworksFromWeb } from '../utils/artworkFetcher';
import { compressImage, storeMediaBlob, storeFileHandle, generateVideoThumbnail, createLiveObjectUrl } from '../utils/mediaStorage';
import { parseMediaUrl, fetchLinkMetadata, type ParsedMedia } from '../utils/mediaUrlParser';
import {
  type BackgroundPlaylistConfig,
  type BackgroundPlaylistItem,
  DEFAULT_BACKGROUND_PLAYLIST_CONFIG,
} from '../utils/countdown';
import {
  buildDriveStreamUrl,
  buildDriveSharedImageUrl,
  buildDriveSharedPreviewUrl,
  formatFileSize,
} from '../utils/googleDrive';
import { GoogleDriveMediaTab } from './GoogleDriveMediaTab';
import { BackgroundPlaylistTab } from './BackgroundPlaylistTab';

interface BackgroundModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenInterests: () => void;
  activeBackground: BackgroundItem;
  setActiveBackground: (bg: BackgroundItem, asMotion?: boolean) => void;
  activeCustomUrl?: string;
  setActiveCustomUrl: (url: string | undefined, mediaMeta?: { isVideo?: boolean; isYouTube?: boolean; youTubeId?: string; name?: string; id?: string }) => void;
  initialTab?: TabType;
  activeCountdown?: { id: string; title: string; category?: string };
  appMode?: 'countdown' | 'pomodoro';
  playlist?: BackgroundPlaylistConfig;
  playlistIndex?: number;
  onUpdatePlaylist?: (next: BackgroundPlaylistConfig, nextIndex?: number) => void;
  onJumpPlaylistIndex?: (index: number) => void;
}

export type TabType = 'curated' | 'gdrive' | 'playlist' | 'web' | 'custom' | 'daily';

const SEARCH_SUGGESTIONS = [
  'Avengers: Doomsday',
  'Doctor Doom Latveria',
  'Secret Wars Battleworld',
  'Cyberpunk Neo City',
  'Gothic Castle Throne',
  'Seoul Sunset Skyline',
  'Cozy Aesthetic Cafe',
];

export const BackgroundModal: React.FC<BackgroundModalProps> = ({
  isOpen,
  onClose,
  onOpenInterests,
  activeBackground,
  setActiveBackground,
  activeCustomUrl,
  setActiveCustomUrl,
  initialTab = 'curated',
  activeCountdown,
  appMode = 'countdown',
  playlist,
  playlistIndex = 0,
  onUpdatePlaylist,
  onJumpPlaylistIndex,
}) => {
  const {
    currentUser,
    addCustomImage,
    removeCustomImage,
    saveRotationArtwork,
    updatePreferences,
    driveAccessToken,
  } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newImageName, setNewImageName] = useState('');
  const [collectionName] = useState('My Wallpapers');
  const [uploadError, setUploadError] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [curatedFilter, setCuratedFilter] = useState<'all' | 'video' | 'youtube' | UserInterest>('all');

  const activePlaylist = playlist || DEFAULT_BACKGROUND_PLAYLIST_CONFIG;
  const playlistItems = activePlaylist.items || [];

  // Web Art Discovery State
  const [webArtworks, setWebArtworks] = useState<BackgroundItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [hasLoadedWeb, setHasLoadedWeb] = useState(false);

  // Media URL Parsing & Detection State
  const [detectedMedia, setDetectedMedia] = useState<ParsedMedia | null>(null);
  const [isFetchingMeta, setIsFetchingMeta] = useState(false);
  const [urlDriveKind, setUrlDriveKind] = useState<'video' | 'image'>('video');

  // 24h Rotation State
  const isAutoRotate = currentUser?.preferences?.autoRotate24h !== false;
  const [dailyOffset, setDailyOffset] = useState(0);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const customImages = currentUser?.preferences?.customImages || [];

  const findPlaylistIndex = (candidate: Partial<BackgroundPlaylistItem>): number => {
    return playlistItems.findIndex(
      (p) =>
        (candidate.id && p.id === candidate.id) ||
        (candidate.driveFileId && p.driveFileId === candidate.driveFileId) ||
        (candidate.curatedId && p.curatedId === candidate.curatedId) ||
        (candidate.customMediaId && p.customMediaId === candidate.customMediaId)
    );
  };

  const toggleItemInPlaylist = (candidate: BackgroundPlaylistItem) => {
    if (!onUpdatePlaylist) return;
    soundEngine.playSelect();
    const existingIdx = findPlaylistIndex(candidate);
    if (existingIdx >= 0) {
      const nextItems = playlistItems.filter((_, i) => i !== existingIdx);
      const nextIdx =
        playlistIndex >= nextItems.length ? 0 : existingIdx < playlistIndex ? Math.max(0, playlistIndex - 1) : playlistIndex;
      onUpdatePlaylist(
        {
          ...activePlaylist,
          enabled: nextItems.length === 0 ? false : activePlaylist.enabled,
          items: nextItems,
        },
        nextIdx
      );
      showToast(`Removed "${candidate.title}" from Loop Playlist`);
      return;
    }

    const nextItems = [...playlistItems, candidate];
    const autoEnable = nextItems.length >= 2 ? true : activePlaylist.enabled;
    onUpdatePlaylist({ ...activePlaylist, enabled: autoEnable, items: nextItems });
    if (nextItems.length >= 2) {
      showToast(`🔁 Added #${nextItems.length} "${candidate.title}" · Loop Playlist active!`);
    } else {
      showToast(`✓ Added #1 "${candidate.title}" — add 1+ more to start looping`);
    }
  };

  const addMultipleToPlaylist = (candidates: BackgroundPlaylistItem[]) => {
    if (!onUpdatePlaylist || candidates.length === 0) return;
    const nextItems = [...playlistItems];
    let added = 0;
    for (const c of candidates) {
      const exists = nextItems.some(
        (p) =>
          p.id === c.id ||
          (c.driveFileId && p.driveFileId === c.driveFileId) ||
          (c.curatedId && p.curatedId === c.curatedId) ||
          (c.customMediaId && p.customMediaId === c.customMediaId)
      );
      if (!exists) {
        nextItems.push(c);
        added++;
      }
    }
    if (added === 0) {
      showToast('Selected items are already in your Loop Playlist');
      return;
    }
    const autoEnable = nextItems.length >= 2 ? true : activePlaylist.enabled;
    onUpdatePlaylist({ ...activePlaylist, enabled: autoEnable, items: nextItems });
    soundEngine.playSuccessCheck();
    showToast(`🔁 Added ${added} items · Loop Playlist has ${nextItems.length} slides`);
  };

  const curatedToPlaylistItem = (item: BackgroundItem): BackgroundPlaylistItem => ({
    id: `pl_curated_${item.id}`,
    title: item.title,
    url: item.videoUrl || item.imageUrl,
    thumbnailUrl: item.imageUrl,
    sourceType: 'curated',
    curatedId: item.id,
    isVideo: Boolean(item.isVideo || item.videoUrl),
    isYouTube: Boolean(item.isYouTube),
    youTubeId: item.youTubeId,
  });

  const customImgToPlaylistItem = (img: UserCustomImage): BackgroundPlaylistItem => ({
    id: `pl_custom_${img.id}`,
    title: img.name,
    url: img.url,
    thumbnailUrl: img.thumbnailDataUrl || (!img.isVideo && !img.isYouTube ? img.url : undefined),
    sourceType: img.isGoogleDrive ? 'gdrive' : img.isYouTube ? 'youtube' : 'custom',
    customMediaId: img.id,
    driveFileId: img.driveFileId,
    driveMimeType: img.driveMimeType,
    isVideo: Boolean(img.isVideo),
    isYouTube: Boolean(img.isYouTube),
    youTubeId: img.youTubeId,
    isGoogleDrive: Boolean(img.isGoogleDrive),
  });

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 'curated');
      if (appMode === 'pomodoro') {
        setCuratedFilter('cozy');
      } else {
        setCuratedFilter('all');
      }
    }
  }, [isOpen, initialTab, appMode]);

  // Load artworks matched to active countdown when Web tab is opened or countdown changes
  useEffect(() => {
    if (isOpen && activeTab === 'web' && !hasLoadedWeb) {
      loadWebArtworks();
    }
  }, [isOpen, activeTab, activeCountdown?.title]);

  const loadWebArtworks = async (query?: string) => {
    setIsSearching(true);
    try {
      if (query && query.trim()) {
        const results = await fetchArtworksFromWeb(query.trim(), 12);
        setWebArtworks(results);
      } else if (activeCountdown) {
        const results = await fetchArtworksForCountdown(activeCountdown.title, activeCountdown.category || 'marvel');
        setWebArtworks(results);
      } else {
        const results = await fetchArtworksFromWeb('avengers doomsday cinematic', 12);
        setWebArtworks(results);
      }
      setHasLoadedWeb(true);
    } catch (e) {
      console.error('Failed to load web artworks:', e);
    } finally {
      setIsSearching(false);
    }
  };

  const interests = currentUser?.preferences?.interests || (['doom', 'marvel'] as UserInterest[]);
  const todayDaily = getDailyBackground(interests, dailyOffset);
  const tomorrowDaily = getDailyBackground(interests, dailyOffset + 1);

  if (!isOpen) return null;

  const pausePlaylistOnSinglePick = () => {
    if (activePlaylist.enabled && onUpdatePlaylist) {
      onUpdatePlaylist({ ...activePlaylist, enabled: false });
    }
  };

  // Unified Wallpaper & Video Activators (delegates persistence & mode-separation to App handlers)
  const handleSelectCustom = (url: string, name?: string, isVideo?: boolean, isYouTube?: boolean, youTubeId?: string, mediaId?: string) => {
    pausePlaylistOnSinglePick();
    const matched = customImages.find(i => i.url === url || i.id === url || (mediaId && i.id === mediaId));
    const finalIsYouTube = isYouTube !== undefined ? isYouTube : Boolean(matched?.isYouTube);
    const finalYouTubeId = youTubeId || matched?.youTubeId;
    const finalIsVideo = isVideo !== undefined ? isVideo : Boolean(matched?.isVideo || finalIsYouTube || url.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i));
    setActiveCustomUrl(url, { isVideo: finalIsVideo, isYouTube: finalIsYouTube, youTubeId: finalYouTubeId, name, id: mediaId || matched?.id });
    showToast(`✓ Wallpaper applied: ${name || 'Custom Media'}`);
  };

  const handleSelectCurated = (item: BackgroundItem, asMotion?: boolean) => {
    pausePlaylistOnSinglePick();
    setActiveBackground(item, asMotion);
    const isVid = asMotion !== undefined ? asMotion : Boolean(item.isVideo);
    showToast(`✓ ${isVid ? 'Motion Background' : 'Artwork'} applied: ${item.title}`);
  };

  const handleSelectDaily = (item: BackgroundItem) => {
    pausePlaylistOnSinglePick();
    setActiveBackground(item);
    updatePreferences({ lastRotationTimestamp: Date.now() });
    showToast(`✓ Daily wallpaper applied: ${item.title}`);
  };

  const handleToggleAutoRotate = () => {
    const next = !isAutoRotate;
    updatePreferences({ autoRotate24h: next });
    soundEngine.playUiClick();
    showToast(next ? '✓ 24-Hour Auto-Rotation Enabled' : '○ 24-Hour Auto-Rotation Disabled');
  };

  const handleForceRotate = () => {
    const nextOffset = dailyOffset + 1;
    setDailyOffset(nextOffset);
    const nextItem = getDailyBackground(interests, nextOffset);
    handleSelectDaily(nextItem);
  };

  const handleSaveToWallpapers = (item: BackgroundItem) => {
    addCustomImage({
      name: item.title,
      url: item.videoUrl || item.imageUrl,
      collectionName: item.isYouTube ? 'YouTube Ambient Loops' : 'Web Saved Art',
      isVideo: item.isVideo,
      isYouTube: item.isYouTube,
      youTubeId: item.youTubeId,
      thumbnailDataUrl: item.imageUrl,
    });
    soundEngine.playSuccessCheck();
    showToast(`✓ Saved "${item.title}" to My Wallpapers!`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      loadWebArtworks(searchQuery.trim());
    }
  };

  // Listen to URL input changes to auto-detect YouTube / Google Drive and fetch title/thumbnail
  const handleUrlChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNewImageUrl(val);
    if (!val.trim()) {
      setDetectedMedia(null);
      return;
    }
    const parsed = parseMediaUrl(val);
    setDetectedMedia(parsed);

    if (parsed.type === 'youtube' && parsed.id) {
      setIsFetchingMeta(true);
      try {
        const meta = await fetchLinkMetadata(val);
        if (!newImageName || newImageName.startsWith('YouTube:')) {
          setNewImageName(meta.title);
        }
      } catch {}
      setIsFetchingMeta(false);
    }
  };

  // Handle URL Add (Supports YouTube, Google Drive, Web Videos, Motion Loops & Images)
  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newImageUrl.trim()) return;
    try {
      new URL(newImageUrl.trim());
    } catch {
      setUploadError('Please enter a valid media URL');
      return;
    }

    const trimmed = newImageUrl.trim();
    const parsed = parseMediaUrl(trimmed);

    if (parsed.type === 'gdrive' && parsed.id) {
      const isVid = urlDriveKind === 'video';
      const driveUrl = driveAccessToken
        ? buildDriveStreamUrl(parsed.id, isVid ? 'video/mp4' : 'image/jpeg')
        : isVid
        ? buildDriveSharedPreviewUrl(parsed.id)
        : buildDriveSharedImageUrl(parsed.id);
      const title =
        newImageName.trim() ||
        (isVid ? `Google Drive Video (${parsed.id.slice(0, 6)})` : `Google Drive Photo (${parsed.id.slice(0, 6)})`);
      const mediaId = `gdrive_${parsed.id}`;
      addCustomImage({
        id: mediaId,
        name: title,
        url: driveUrl,
        collectionName: 'Google Drive',
        isVideo: isVid,
        isGoogleDrive: true,
        driveFileId: parsed.id,
        driveMimeType: isVid ? 'video/mp4' : 'image/jpeg',
        thumbnailDataUrl: parsed.thumbnailUrl,
      });
      handleSelectCustom(driveUrl, title, isVid, false, undefined, mediaId);
      setNewImageUrl('');
      setNewImageName('');
      setDetectedMedia(null);
      setUploadError('');
      return;
    }

    const isYouTube = parsed.type === 'youtube';
    const isVideo = isYouTube || parsed.type === 'video' || Boolean(trimmed.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i));
    const youTubeId = isYouTube ? parsed.id : undefined;
    const title = newImageName.trim() || parsed.defaultTitle || (isVideo ? 'Custom Motion Video' : 'Custom Artwork');
    const mediaId = `media_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const thumbnailDataUrl = isYouTube && parsed.id ? `https://img.youtube.com/vi/${parsed.id}/maxresdefault.jpg` : parsed.thumbnailUrl;

    addCustomImage({
      id: mediaId,
      name: title,
      url: trimmed,
      collectionName: isYouTube ? 'YouTube Ambient Media' : (collectionName.trim() || 'Custom Media'),
      isVideo,
      isYouTube,
      youTubeId,
      thumbnailDataUrl,
    });

    handleSelectCustom(trimmed, title, isVideo, isYouTube, youTubeId, mediaId);
    setNewImageUrl('');
    setNewImageName('');
    setDetectedMedia(null);
    setUploadError('');
  };

  const processLocalFiles = async (
    entries: Array<{ file: File; fileHandle?: unknown }>
  ) => {
    if (entries.length === 0) return;
    setIsUploadingFile(true);
    setUploadError('');

    const createdPlaylistItems: BackgroundPlaylistItem[] = [];
    let lastApplied: { url: string; name: string; isVideo: boolean; id: string } | null = null;
    const MAX_IDB_PERSIST_BYTES = 250 * 1024 * 1024;

    try {
      for (const { file, fileHandle } of entries) {
        const isVideo = file.type.startsWith('video/') || !!file.name.match(/\.(mp4|webm|mov|mkv|avi|m4v)$/i);
        const isImage = file.type.startsWith('image/') || !!file.name.match(/\.(png|jpe?g|webp|gif|svg)$/i);
        if (!isVideo && !isImage) continue;

        const title = file.name.replace(/\.[^/.]+$/, '');
        const mediaId = `media_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        if (isVideo) {
          const { thumbnailDataUrl, duration } = await generateVideoThumbnail(file);
          let storageKey: string | undefined;
          let hasHandle = false;
          try {
            if (fileHandle) {
              storageKey = await storeFileHandle(mediaId, fileHandle);
              hasHandle = true;
            } else if (file.size <= MAX_IDB_PERSIST_BYTES) {
              storageKey = await storeMediaBlob(mediaId, file);
            }
          } catch (storageErr) {
            console.warn('Skipping IndexedDB video persistence on mobile quota limit:', storageErr);
          }
          const displayUrl = createLiveObjectUrl(file);

          const created = addCustomImage(
            {
              id: mediaId,
              name: title,
              url: displayUrl,
              collectionName: file.size > MAX_IDB_PERSIST_BYTES ? 'Large Disk Videos' : 'Uploaded Videos',
              storageKey,
              thumbnailDataUrl,
              isVideo: true,
              fileSizeBytes: file.size,
              durationSec: duration ? Math.round(duration) : undefined,
              hasFileHandle: hasHandle,
            },
            { skipApply: entries.length > 1 }
          );
          createdPlaylistItems.push(customImgToPlaylistItem(created));
          lastApplied = { url: displayUrl, name: title, isVideo: true, id: mediaId };
        } else {
          const { blob, thumbnailDataUrl } = await compressImage(file);
          let storageKey: string | undefined;
          try {
            storageKey = await storeMediaBlob(mediaId, blob);
          } catch (storageErr) {
            console.warn('Skipping IndexedDB image persistence:', storageErr);
          }
          const displayUrl = createLiveObjectUrl(blob);

          const created = addCustomImage(
            {
              id: mediaId,
              name: title,
              url: displayUrl,
              collectionName: 'Uploaded Wallpapers',
              storageKey,
              thumbnailDataUrl,
              isVideo: false,
              fileSizeBytes: file.size,
            },
            { skipApply: entries.length > 1 }
          );
          createdPlaylistItems.push(customImgToPlaylistItem(created));
          lastApplied = { url: displayUrl, name: title, isVideo: false, id: mediaId };
        }
      }

      if (createdPlaylistItems.length === 0) {
        setUploadError('Please choose valid image (PNG, JPG, WebP, GIF) or video files (MP4, WebM, MOV, MKV).');
      } else if (createdPlaylistItems.length > 1 && onUpdatePlaylist) {
        addMultipleToPlaylist(createdPlaylistItems);
      } else if (lastApplied) {
        handleSelectCustom(lastApplied.url, lastApplied.name, lastApplied.isVideo, false, undefined, lastApplied.id);
        showToast(`✓ ${lastApplied.isVideo ? 'Video' : 'Image'} applied: ${lastApplied.name}`);
      }
    } catch (err) {
      console.error('Failed to process uploaded files:', err);
      setUploadError('Failed to process one or more files. Please try another video or image.');
    } finally {
      setIsUploadingFile(false);
    }
  };

  // Handle Multi-File Upload (supports large 4K videos + multiple photos/videos into loop!)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    await processLocalFiles(selected.map((file) => ({ file })));
  };

  // Handle Huge Disk Video / Photo Picker via File System Access API (zero multi-GB duplication!)
  const handlePickHugeLocalFiles = async () => {
    const win = window as unknown as {
      showOpenFilePicker?: (opts: {
        multiple?: boolean;
        types?: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<Array<{ getFile: () => Promise<File> }>>;
    };
    if (!win.showOpenFilePicker) return;
    try {
      const handles = await win.showOpenFilePicker({
        multiple: true,
        types: [
          {
            description: 'High-Res Videos & Images',
            accept: {
              'video/*': ['.mp4', '.webm', '.mov', '.mkv', '.m4v'],
              'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
            },
          },
        ],
      });
      const entries = await Promise.all(
        handles.map(async (h) => ({ file: await h.getFile(), fileHandle: h }))
      );
      await processLocalFiles(entries);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setUploadError('Could not read selected file from disk.');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/25 backdrop-blur-[2px] animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full sm:max-w-2xl h-[90dvh] sm:h-full flex flex-col rounded-t-3xl sm:rounded-none bg-neutral-950/90 border-t sm:border-t-0 sm:border-l border-white/15 backdrop-blur-2xl shadow-[-16px_0_60px_rgba(0,0,0,0.75)] text-white overflow-hidden animate-sheet-up sm:animate-slide-left">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300 shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black font-display text-white truncate">
                Artwork &amp; Wallpaper Studio
              </h2>
              <p className="text-[11px] text-neutral-400 truncate">
                High-Resolution Artworks • Live Canvas Preview • 24h Auto-Rotation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Close Artwork Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher & Interest Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-white/5 bg-neutral-900/40">
          <div className="flex items-center gap-2 overflow-x-auto py-1">
            <button
              onClick={() => setActiveTab('curated')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
                activeTab === 'curated'
                  ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(0,255,136,0.4)]'
                  : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              🎨 Curated ({CURATED_BACKGROUNDS.length})
            </button>
            <button
              onClick={() => setActiveTab('gdrive')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'gdrive'
                  ? 'bg-sky-400 text-black shadow-[0_0_15px_rgba(56,189,248,0.45)]'
                  : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Google Drive</span>
              {driveAccessToken && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
            </button>
            <button
              onClick={() => setActiveTab('playlist')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'playlist'
                  ? 'bg-violet-500 text-white shadow-[0_0_15px_rgba(139,92,246,0.45)]'
                  : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop ({playlistItems.length})</span>
              {activePlaylist.enabled && playlistItems.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('web')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'web'
                  ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(0,255,136,0.4)]'
                  : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web Art</span>
            </button>
            <button
              onClick={() => setActiveTab('daily')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'daily'
                  ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(0,255,136,0.4)]'
                  : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>24h Auto</span>
              {isAutoRotate && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
            </button>
            <button
              onClick={() => setActiveTab('custom')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
                activeTab === 'custom'
                  ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(0,255,136,0.4)]'
                  : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              🖼️ Uploads ({customImages.length})
            </button>
          </div>

          <button
            onClick={() => {
              onClose();
              onOpenInterests();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/70 text-xs font-semibold transition-all shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Artwork Interests</span>
          </button>
        </div>

        {/* Floating Action Confirmation Toast inside Modal */}
        {toastMessage && (
          <div className="bg-emerald-500/20 border-b border-emerald-500/40 px-6 py-2.5 flex items-center justify-between text-xs text-emerald-300 animate-fade-in">
            <span className="flex items-center gap-2 font-bold">
              <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
              <span>{toastMessage}</span>
            </span>
            <span className="text-[10px] uppercase font-mono text-emerald-400/80">Live On Screen</span>
          </div>
        )}

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: CURATED ARTWORKS GALLERY */}
          {activeTab === 'curated' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-neutral-400 gap-2 mb-1">
                <span>Click any high-resolution artwork or motion loop to apply it immediately:</span>
                <span className="text-emerald-400 font-mono text-[11px]">100% Legit HD Art • Motion &amp; YouTube Ready</span>
              </div>

              {/* Filter Pills for Artworks & Motion Backgrounds */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
                {[
                  { id: 'all', label: `All Artworks (${CURATED_BACKGROUNDS.length})` },
                  { id: 'cozy', label: '☕ Cozy Study' },
                  { id: 'video', label: `▶ Motion Loops (${CURATED_BACKGROUNDS.filter(b => b.isVideo && !b.isYouTube).length})` },
                  { id: 'youtube', label: `▶ YouTube 4K (${CURATED_BACKGROUNDS.filter(b => b.isYouTube).length})` },
                  { id: 'doom', label: 'Doctor Doom' },
                  { id: 'marvel', label: 'Avengers' },
                  { id: 'cyberpunk', label: 'Cyberpunk' },
                  { id: 'secretwars', label: 'Secret Wars' },
                  { id: 'comics', label: 'Vintage Comics' },
                  { id: 'darkart', label: 'Dark Sorcery' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setCuratedFilter(tab.id as any);
                      soundEngine.playUiClick();
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all text-xs ${
                      curatedFilter === tab.id
                        ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(0,255,136,0.4)]'
                        : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {CURATED_BACKGROUNDS.filter(item => {
                  if (curatedFilter === 'all') return true;
                  if (curatedFilter === 'video') return item.isVideo && !item.isYouTube;
                  if (curatedFilter === 'youtube') return item.isYouTube;
                  return item.category === curatedFilter;
                }).map(item => {
                  const isActive = !activeCustomUrl && activeBackground?.id === item.id;
                  const isSaved = customImages.some(img => img.url === (item.videoUrl || item.imageUrl) || img.name === item.title);
                  const plItem = curatedToPlaylistItem(item);
                  const loopIdx = findPlaylistIndex(plItem);
                  const inLoop = loopIdx >= 0;
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectCurated(item)}
                      className={`group relative h-48 rounded-2xl overflow-hidden border cursor-pointer transition-all hover:scale-[1.02] ${
                        isActive
                          ? 'border-emerald-500 ring-2 ring-emerald-500 shadow-[0_0_20px_rgba(0,255,136,0.4)]'
                          : 'border-white/10 hover:border-emerald-500/50'
                      }`}
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-black/70 backdrop-blur-md border border-white/10 text-neutral-200">
                          {item.category}
                        </span>
                        {item.isYouTube ? (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-rose-600/90 text-white shadow-md flex items-center gap-0.5">
                            ▶ YouTube
                          </span>
                        ) : item.isVideo ? (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-violet-600/90 text-white shadow-md flex items-center gap-0.5">
                            ▶ Motion
                          </span>
                        ) : null}
                      </div>
                      <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10 flex-wrap justify-end max-w-[70%]">
                        {isActive && (
                          <div className="px-2.5 py-1 rounded-full bg-emerald-500 text-black text-[10px] font-black uppercase flex items-center gap-1 shadow-[0_0_10px_rgba(0,255,136,0.8)]">
                            <Check className="w-3.5 h-3.5 stroke-[3]" /> Active
                          </div>
                        )}
                        {onUpdatePlaylist && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleItemInPlaylist(plItem);
                            }}
                            className={`px-2 py-1 rounded-full text-[10px] font-bold shadow-md flex items-center gap-1 transition-all ${
                              inLoop
                                ? 'bg-violet-600 text-white shadow-[0_0_12px_rgba(124,58,237,0.65)]'
                                : 'bg-black/75 hover:bg-violet-600 text-white border border-white/15 opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
                            }`}
                            title={inLoop ? 'Remove from Loop Playlist' : 'Add to Multi-Background Loop Playlist'}
                          >
                            {inLoop ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            <span>{inLoop ? `#${loopIdx + 1}` : 'Loop'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            soundEngine.playSelect();
                            saveRotationArtwork(item);
                            soundEngine.playSuccessCheck();
                            showToast(`✓ Saved "${item.title}" to Vault forever!`);
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold shadow-md flex items-center gap-1 transition-all ${
                            isSaved
                              ? 'bg-emerald-500 text-black'
                              : 'bg-black/70 hover:bg-emerald-500 text-white hover:text-black opacity-0 group-hover:opacity-100'
                          }`}
                          title={isSaved ? 'Saved in Vault' : 'Save rotation artwork to Vault forever'}
                        >
                          {isSaved ? <BookmarkCheck className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                          <span>{isSaved ? 'Saved' : 'Save Forever'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectCurated(item, true);
                          }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-bold shadow-md flex items-center gap-1 hover:scale-105 transition-all"
                          title="Apply as Motion Background with playback & sound controls"
                        >
                          🎬 Motion Mode
                        </button>
                      </div>
                      <div className="absolute bottom-3 left-3 right-3">
                        <h4 className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors truncate drop-shadow">
                          {item.title}
                        </h4>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-[10px] text-neutral-300 truncate max-w-[160px]">
                            {item.artistCredit || 'Curated Archive'}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.palette.primary }} />
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.palette.secondary }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: GOOGLE DRIVE LARGE VIDEO & PHOTO STREAMING */}
          {activeTab === 'gdrive' && (
            <GoogleDriveMediaTab
              activeUrl={activeCustomUrl}
              playlistItems={playlistItems}
              onApplyMedia={(plItem) =>
                handleSelectCustom(
                  plItem.url,
                  plItem.title,
                  plItem.isVideo,
                  false,
                  undefined,
                  plItem.customMediaId
                )
              }
              onToggleInPlaylist={toggleItemInPlaylist}
              onAddMultipleToPlaylist={addMultipleToPlaylist}
              onShowToast={showToast}
            />
          )}

          {/* TAB: MULTI-BACKGROUND PLAYLIST LOOP BUILDER */}
          {activeTab === 'playlist' && (
            <BackgroundPlaylistTab
              appMode={appMode}
              playlist={activePlaylist}
              currentIndex={playlistIndex}
              onUpdatePlaylist={(next, nextIdx) => onUpdatePlaylist?.(next, nextIdx)}
              onJumpToIndex={(idx) => onJumpPlaylistIndex?.(idx)}
              onOpenSourceTab={(tab) => setActiveTab(tab)}
              onShowToast={showToast}
            />
          )}

          {/* TAB 2: LIVE WEB ART DISCOVERY (Matched to Clock & Live Search) */}
          {activeTab === 'web' && (
            <div className="space-y-6">
              {/* Contextual Clock Match Banner */}
              {activeCountdown && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-neutral-900/60 to-purple-950/40 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500 text-black">
                        Active Clock
                      </span>
                      <h3 className="font-bold text-sm text-white">
                        {activeCountdown.title}
                      </h3>
                    </div>
                    <p className="text-xs text-neutral-400 mt-1">
                      Showing web artworks contextually related to this countdown's title &amp; theme.
                    </p>
                  </div>
                  <button
                    onClick={() => loadWebArtworks()}
                    disabled={isSearching}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-all flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,255,136,0.3)] shrink-0 disabled:opacity-50"
                  >
                    {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Re-Match Clock Art</span>
                  </button>
                </div>
              )}

              {/* Live Search Bar */}
              <form onSubmit={handleSearchSubmit} className="relative flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search any artwork on the web (e.g. Doomsday, Cyberpunk, Gothic, Starfield)..."
                    className="w-full pl-11 pr-4 py-3 rounded-2xl bg-neutral-900/80 border border-white/10 text-white placeholder-neutral-500 text-sm focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearching || !searchQuery.trim()}
                  className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                >
                  {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span>Search</span>
                </button>
              </form>

              {/* Quick Search Suggestion Chips */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="text-[11px] text-neutral-400 shrink-0">Quick Themes:</span>
                {SEARCH_SUGGESTIONS.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSearchQuery(s);
                      loadWebArtworks(s);
                    }}
                    className="px-3 py-1 rounded-lg text-xs bg-white/5 hover:bg-emerald-500/20 text-neutral-300 hover:text-emerald-300 border border-white/5 hover:border-emerald-500/30 transition-all shrink-0"
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Artworks Grid */}
              {isSearching ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
                  <p className="text-sm text-neutral-400">Discovering high-definition web artworks...</p>
                </div>
              ) : webArtworks.length === 0 ? (
                <div className="py-16 text-center text-neutral-400">
                  <Globe className="w-12 h-12 mx-auto text-neutral-600 mb-3" />
                  <p className="text-sm">No artworks found. Try another search query above.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {webArtworks.map(item => {
                    const isActive = activeCustomUrl === item.imageUrl || (!activeCustomUrl && activeBackground?.id === item.id);
                    return (
                      <div
                        key={item.id}
                        className={`group relative h-52 rounded-2xl overflow-hidden border transition-all ${
                          isActive
                            ? 'border-emerald-500 ring-2 ring-emerald-500 shadow-[0_0_20px_rgba(0,255,136,0.4)]'
                            : 'border-white/10 hover:border-emerald-500/50'
                        }`}
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
                        
                        {/* Top action row */}
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-black/70 backdrop-blur-md border border-white/10 text-neutral-200">
                            {item.category}
                          </span>
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleSaveToWallpapers(item);
                            }}
                            title="Save to My Wallpapers"
                            className="p-1.5 rounded-lg bg-black/70 hover:bg-emerald-500 hover:text-black text-neutral-300 transition-colors border border-white/10"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isActive && (
                          <div className="absolute top-10 right-3 px-2.5 py-1 rounded-full bg-emerald-500 text-black text-[10px] font-black uppercase flex items-center gap-1 shadow-[0_0_10px_rgba(0,255,136,0.8)]">
                            <Check className="w-3.5 h-3.5 stroke-[3]" /> Active
                          </div>
                        )}

                        {/* Bottom info & apply button */}
                        <div className="absolute bottom-3 left-3 right-3">
                          <h4 className="text-sm font-bold text-white truncate drop-shadow">
                            {item.title}
                          </h4>
                          <p className="text-[10px] text-neutral-300 truncate mt-0.5">
                            {item.artistCredit}
                          </p>
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/10">
                            <div className="flex items-center gap-1">
                              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.palette.primary }} />
                              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.palette.secondary }} />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSelectCustom(item.imageUrl, item.title)}
                              className="px-3 py-1 rounded-lg bg-emerald-500/90 hover:bg-emerald-400 text-black text-[11px] font-bold uppercase transition-all shadow"
                            >
                              Apply
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: 24-HOUR AUTO-ROTATION STUDIO */}
          {activeTab === 'daily' && (
            <div className="space-y-6">
              {/* 24h Auto-Rotation Switch Card */}
              <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-400" />
                    <h3 className="font-bold text-base text-white">
                      24-Hour Artwork Auto-Rotation
                    </h3>
                  </div>
                  <p className="text-xs text-neutral-300 mt-1 max-w-xl">
                    When enabled, Journal automatically rotates your background every 24 hours to a fresh masterpiece matching your interests and active countdown theme.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={handleForceRotate}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all flex items-center gap-1.5"
                    title="Advance to next daily artwork"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Rotate Now</span>
                  </button>
                  <button
                    onClick={handleToggleAutoRotate}
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase transition-all flex items-center gap-2 ${
                      isAutoRotate
                        ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(0,255,136,0.5)]'
                        : 'bg-neutral-800 text-neutral-400 border border-white/10'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${isAutoRotate ? 'bg-black' : 'bg-neutral-500'}`} />
                    <span>{isAutoRotate ? 'Auto-Rotate: ON' : 'Auto-Rotate: OFF'}</span>
                  </button>
                </div>
              </div>

              {/* Today's Active Spotlight Artwork */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-3 flex items-center gap-2">
                  <span>Today's Rotation Artwork</span>
                  {!activeCustomUrl && activeBackground?.id === todayDaily.id && (
                    <span className="text-emerald-400 text-[10px] font-mono">• Active Right Now</span>
                  )}
                </h4>
                <div
                  onClick={() => handleSelectDaily(todayDaily)}
                  className="group relative h-64 sm:h-80 rounded-2xl overflow-hidden border border-white/20 cursor-pointer shadow-xl transition-all hover:scale-[1.01]"
                >
                  <img
                    src={todayDaily.imageUrl}
                    alt={todayDaily.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between">
                    <div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500 text-black mb-2 inline-block">
                        {todayDaily.category.toUpperCase()}
                      </span>
                      <h4 className="text-2xl font-black font-display text-white drop-shadow-md">
                        {todayDaily.title}
                      </h4>
                      <p className="text-xs text-neutral-300 max-w-xl mt-1 line-clamp-2">
                        {todayDaily.description}
                      </p>
                      <p className="text-[11px] text-neutral-400 mt-1">
                        Credit: {todayDaily.artistCredit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playSelect();
                          saveRotationArtwork(todayDaily);
                          soundEngine.playSuccessCheck();
                          showToast(`✓ Saved "${todayDaily.title}" to Vault forever!`);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono tracking-wider flex items-center gap-1.5 transition-all ${
                          customImages.some(img => img.url === (todayDaily.videoUrl || todayDaily.imageUrl) || img.name === todayDaily.title)
                            ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 cursor-default'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg hover:scale-105'
                        }`}
                      >
                        {customImages.some(img => img.url === (todayDaily.videoUrl || todayDaily.imageUrl) || img.name === todayDaily.title) ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            <span>Saved in Vault</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>Save Forever</span>
                          </>
                        )}
                      </button>
                      {!activeCustomUrl && activeBackground?.id === todayDaily.id && (
                        <div className="w-9 h-9 rounded-full bg-emerald-500 text-black flex items-center justify-center font-bold shadow-[0_0_15px_rgba(0,255,136,0.8)]">
                          <Check className="w-5 h-5 stroke-[3]" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tomorrow's Preview */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-3">
                  Upcoming Tomorrow (24h Preview)
                </h4>
                <div
                  onClick={() => handleSelectDaily(tomorrowDaily)}
                  className="group relative h-36 rounded-xl overflow-hidden border border-white/10 cursor-pointer hover:border-emerald-500/50 transition-all opacity-80 hover:opacity-100"
                >
                  <img
                    src={tomorrowDaily.imageUrl}
                    alt={tomorrowDaily.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-mono text-emerald-400 uppercase">Upcoming Tomorrow</span>
                      <h5 className="text-sm font-bold text-white">{tomorrowDaily.title}</h5>
                    </div>
                    <span className="text-xs text-neutral-300 font-semibold px-3 py-1 rounded-lg bg-white/10 group-hover:bg-emerald-500 group-hover:text-black transition-colors">
                      Activate Early
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: UPLOADS & CUSTOM WALLPAPERS */}
          {activeTab === 'custom' && (
            <div className="space-y-6">
              {/* Upload Dropzones */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Multi-File & Huge Video Upload */}
                <div className="p-5 rounded-2xl bg-white/5 border border-white/10 hover:border-emerald-500/40 transition-colors flex flex-col justify-center items-center text-center relative overflow-hidden gap-2.5">
                  <Upload className="w-8 h-8 text-emerald-400" />
                  <div>
                    <p className="text-sm font-bold text-white mb-0.5">Upload Photos or Big Videos</p>
                    <p className="text-[11px] text-neutral-400">
                      Select 1 or many files at once — picking multiple auto-builds a loop!
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <label className={`cursor-pointer px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-all shadow flex items-center gap-1.5 ${isUploadingFile ? 'opacity-75 pointer-events-none' : ''}`}>
                      {isUploadingFile ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Processing...</span>
                        </>
                      ) : (
                        <span>Choose Files</span>
                      )}
                      <input
                        type="file"
                        multiple
                        accept="image/*,video/*,.mp4,.webm,.mov,.mkv,.m4v"
                        disabled={isUploadingFile}
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    {typeof window !== 'undefined' && 'showOpenFilePicker' in window && (
                      <button
                        type="button"
                        disabled={isUploadingFile}
                        onClick={() => void handlePickHugeLocalFiles()}
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-sky-200 flex items-center gap-1.5 transition-colors disabled:opacity-60"
                        title="Play 1GB+ 4K local disk videos directly with zero storage duplication"
                      >
                        <HardDrive className="w-3.5 h-3.5 text-sky-300" />
                        <span>Big Disk Video</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Direct Image, Video, Google Drive, or YouTube URL Add */}
                <form
                  onSubmit={handleAddUrl}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <p className="text-sm font-bold text-white">Add URL / YouTube / Drive</p>
                      {detectedMedia && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          detectedMedia.type === 'youtube'
                            ? 'bg-rose-950 border border-rose-500/50 text-rose-300'
                            : detectedMedia.type === 'gdrive'
                            ? 'bg-sky-950 border border-sky-400/50 text-sky-200'
                            : detectedMedia.type === 'video'
                            ? 'bg-violet-950 border border-violet-500/50 text-violet-300'
                            : 'bg-emerald-950 border border-emerald-500/50 text-emerald-300'
                        }`}>
                          {detectedMedia.type === 'youtube'
                            ? '▶ YouTube'
                            : detectedMedia.type === 'gdrive'
                            ? '☁️ Google Drive'
                            : detectedMedia.type === 'video'
                            ? '🎬 Web Video'
                            : '🖼️ Web Image'}
                        </span>
                      )}
                    </div>
                    <div className="relative mb-2">
                      <input
                        type="url"
                        placeholder="YouTube, Google Drive, .mp4, or image URL"
                        value={newImageUrl}
                        onChange={handleUrlChange}
                        className="w-full px-3 py-2 pr-8 rounded-xl bg-neutral-900 border border-white/10 text-white placeholder-neutral-500 text-xs focus:outline-none focus:border-emerald-500"
                      />
                      {isFetchingMeta && (
                        <Loader2 className="absolute right-2.5 top-2.5 w-4 h-4 text-emerald-400 animate-spin" />
                      )}
                    </div>
                    {detectedMedia?.type === 'gdrive' && (
                      <div className="mb-2 flex items-center justify-between text-[11px] bg-sky-950/35 border border-sky-400/25 rounded-lg px-2.5 py-1.5">
                        <span className="text-sky-200">Drive link type:</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setUrlDriveKind('video')}
                            className={`px-2 py-0.5 rounded font-semibold ${urlDriveKind === 'video' ? 'bg-violet-500 text-white' : 'text-neutral-400'}`}
                          >
                            Video
                          </button>
                          <button
                            type="button"
                            onClick={() => setUrlDriveKind('image')}
                            className={`px-2 py-0.5 rounded font-semibold ${urlDriveKind === 'image' ? 'bg-emerald-500 text-black' : 'text-neutral-400'}`}
                          >
                            Photo
                          </button>
                        </div>
                      </div>
                    )}
                    <input
                      type="text"
                      placeholder="Title / Description (autofilled for YouTube)"
                      value={newImageName}
                      onChange={e => setNewImageName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/10 text-white placeholder-neutral-500 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="mt-3 w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase tracking-wider transition-all"
                  >
                    Save &amp; Apply
                  </button>
                </form>
              </div>

              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-300 text-xs">
                  {uploadError}
                </div>
              )}

              {/* User Custom Wallpaper & Video Grid */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    My Custom Media ({customImages.length})
                  </h4>
                  {customImages.length > 1 && onUpdatePlaylist && (
                    <button
                      type="button"
                      onClick={() =>
                        addMultipleToPlaylist(
                          customImages
                            .filter((i) => Boolean(i && i.id))
                            .map((i) => customImgToPlaylistItem(i))
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/40 text-violet-100 text-[11px] font-bold transition-colors"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      <span>Add All to Loop</span>
                    </button>
                  )}
                </div>
                {customImages.length === 0 ? (
                  <div className="py-12 text-center text-neutral-500 border border-dashed border-white/10 rounded-2xl">
                    <p className="text-sm">No custom wallpapers or videos saved yet.</p>
                    <p className="text-xs text-neutral-600 mt-1">Upload multiple files, connect Google Drive, or paste YouTube links.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {customImages.filter(img => Boolean(img && img.id)).map(img => {
                      const isActive = activeCustomUrl === img.url;
                      const plItem = customImgToPlaylistItem(img);
                      const loopIdx = findPlaylistIndex(plItem);
                      const inLoop = loopIdx >= 0;
                      return (
                        <div
                          key={img.id}
                          onClick={() => handleSelectCustom(img.url, img.name, img.isVideo, img.isYouTube, img.youTubeId, img.id)}
                          onMouseEnter={() => soundEngine.playUiHover()}
                          className={`group relative h-48 rounded-2xl overflow-hidden border cursor-pointer transition-all hover:scale-[1.02] ${
                            isActive
                              ? 'border-emerald-500 ring-2 ring-emerald-500 shadow-[0_0_20px_rgba(0,255,136,0.4)]'
                              : 'border-white/10 hover:border-emerald-500/50'
                          }`}
                        >
                          {img.isYouTube ? (
                            <img
                              src={img.thumbnailDataUrl || (img.youTubeId ? `https://img.youtube.com/vi/${img.youTubeId}/maxresdefault.jpg` : img.url)}
                              alt={img.name}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : img.isVideo ? (
                            img.thumbnailDataUrl ? (
                              <img
                                src={img.thumbnailDataUrl}
                                alt={img.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <video
                                src={img.url}
                                muted
                                playsInline
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            )
                          ) : (
                            <img
                              src={img.url}
                              alt={img.name}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />

                          <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
                            {onUpdatePlaylist && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleItemInPlaylist(plItem);
                                }}
                                className={`px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 transition-all shadow-md ${
                                  inLoop
                                    ? 'bg-violet-600 text-white shadow-[0_0_12px_rgba(124,58,237,0.65)]'
                                    : 'bg-black/75 hover:bg-violet-600 text-white border border-white/15'
                                }`}
                                title={inLoop ? 'Remove from Loop Playlist' : 'Add to Multi-Background Loop Playlist'}
                              >
                                {inLoop ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{inLoop ? `#${loopIdx + 1}` : 'Loop'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                removeCustomImage(img.id);
                                showToast('Removed custom media');
                              }}
                              className="p-2 rounded-lg bg-black/70 hover:bg-rose-600 text-neutral-300 hover:text-white transition-colors"
                              title="Delete Item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
                            {img.isGoogleDrive ? (
                              <div className="px-2 py-0.5 rounded-md bg-sky-600/90 text-white text-[10px] font-black uppercase flex items-center gap-1 shadow-md">
                                ☁️ Drive {img.isVideo ? 'Video' : 'Photo'}
                              </div>
                            ) : img.isYouTube ? (
                              <div className="px-2 py-0.5 rounded-md bg-rose-600/90 text-white text-[10px] font-black uppercase flex items-center gap-1 shadow-md">
                                ▶ YouTube
                              </div>
                            ) : img.isVideo ? (
                              <div className="px-2 py-0.5 rounded-md bg-violet-600/90 text-white text-[10px] font-black uppercase flex items-center gap-1 shadow-md">
                                ▶ Video
                              </div>
                            ) : null}
                            {isActive && (
                              <div className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black text-[10px] font-black uppercase flex items-center gap-1.5 shadow-[0_0_10px_rgba(0,255,136,0.6)]">
                                <Check className="w-3.5 h-3.5 stroke-[3]" /> Active
                              </div>
                            )}
                          </div>

                          <div className="absolute bottom-3 left-3 right-3 pointer-events-none">
                            <p className="text-sm font-bold text-white truncate drop-shadow">{img.name}</p>
                            <p className="text-[10px] text-neutral-300">
                              {img.collectionName}
                              {img.fileSizeBytes ? ` · ${formatFileSize(img.fileSizeBytes)}` : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="px-6 py-3 border-t border-white/10 bg-black/60 flex items-center justify-between text-xs text-neutral-400">
          <span>The clock numerals are transparent and adapt their glow to complement your artwork.</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold transition-colors shadow-[0_0_10px_rgba(0,255,136,0.3)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
