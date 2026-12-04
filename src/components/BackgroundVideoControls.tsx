import React, { useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Video,
  ChevronUp,
  ChevronDown,
  SkipBack,
  SkipForward,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { isAudioFxActive, type AudioFxSettings } from '../utils/countdown';
import { AudioFxControls } from './AudioFxControls';

interface BackgroundVideoControlsProps {
  title?: string;
  isVideoMedia?: boolean;
  isYouTubeMedia?: boolean;
  isDriveEmbed?: boolean;
  isCorsBlocked?: boolean;
  isPlaying: boolean;
  onTogglePlay: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  volume: number;
  onVolumeChange: (vol: number) => void;
  audioFx: AudioFxSettings;
  onAudioFxChange: (fx: AudioFxSettings) => void;
  hasPlaylist?: boolean;
  playlistIndex?: number;
  playlistCount?: number;
  onPlaylistPrev?: () => void;
  onPlaylistNext?: () => void;
  onOpenPlaylistModal?: () => void;
  isHudVisible?: boolean;
  onHudHoverChange?: (hovering: boolean) => void;
  onExpandedChange?: (expanded: boolean) => void;
}

export const BackgroundVideoControls: React.FC<BackgroundVideoControlsProps> = ({
  title = 'Motion Artwork',
  isVideoMedia = true,
  isYouTubeMedia = false,
  isDriveEmbed = false,
  isCorsBlocked = false,
  isPlaying,
  onTogglePlay,
  isMuted,
  onToggleMute,
  volume,
  onVolumeChange,
  audioFx,
  onAudioFxChange,
  hasPlaylist = false,
  playlistIndex = 0,
  playlistCount = 0,
  onPlaylistPrev,
  onPlaylistNext,
  onOpenPlaylistModal,
  isHudVisible = true,
  onHudHoverChange,
  onExpandedChange,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const fxActive = isAudioFxActive(audioFx);

  React.useEffect(() => {
    return () => {
      onExpandedChange?.(false);
    };
  }, [onExpandedChange]);

  const limitationNote = isDriveEmbed
    ? 'Google Drive preview embed controls its own playback — connect Google Drive in Artworks for full Video FX.'
    : isYouTubeMedia
    ? 'YouTube stream active: Speed (0.5×–2×) applies; Reverb, Bass & 8D work on local, uploaded & Google Drive videos.'
    : isCorsBlocked
    ? 'This external video server restricts Web Audio CORS — Speed & Pitch work; Reverb/Bass bypassed.'
    : undefined;

  return (
    <div
      onMouseEnter={() => onHudHoverChange?.(true)}
      onMouseLeave={() => onHudHoverChange?.(false)}
      onTouchStart={() => onHudHoverChange?.(true)}
      onTouchEnd={() => onHudHoverChange?.(false)}
      className={`fixed bottom-20 sm:bottom-4 left-3 sm:left-4 transform-gpu ${
        isExpanded ? 'z-[45]' : 'z-40'
      } flex flex-col items-start select-none transition-all duration-500 motion-reduce:transition-none ${
        isHudVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
      aria-hidden={!isHudVisible}
    >
      <div
        className={`p-1.5 ${
          isExpanded ? 'rounded-2xl w-80 sm:w-[340px] max-h-[72dvh] overflow-y-auto p-3.5 custom-scrollbar' : 'rounded-full w-auto'
        } bg-black/40 hover:bg-black/55 border border-white/15 hover:border-white/25 backdrop-blur-2xl shadow-[0_10px_32px_rgba(0,0,0,0.5)] text-white transition-all duration-300 flex flex-col gap-2`}
      >
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              const next = !isExpanded;
              setIsExpanded(next);
              onExpandedChange?.(next);
              soundEngine.playUiClick();
            }}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 transition-all text-white/90 text-xs font-medium"
            title={hasPlaylist ? 'Toggle Background Loop & Audio FX Controls' : 'Toggle Background Audio & FX Controls'}
          >
            {hasPlaylist ? (
              <Repeat className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Video className="w-3.5 h-3.5 text-violet-300" />
            )}
            <span className="max-w-[96px] truncate text-[10px] uppercase tracking-wider font-mono">
              {hasPlaylist && playlistCount > 1
                ? `Loop ${playlistIndex + 1}/${playlistCount}`
                : 'Motion'}
            </span>
            {fxActive && (
              <Sparkles className="w-3 h-3 text-violet-300 shrink-0" aria-label="Audio FX Active" />
            )}
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-white/60" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-white/60" />
            )}
          </button>

          {hasPlaylist && playlistCount > 1 && onPlaylistPrev && (
            <button
              onClick={() => {
                soundEngine.playUiClick();
                onPlaylistPrev();
              }}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/90 hover:text-black flex items-center justify-center transition-all text-white"
              title="Previous Background in Loop"
              aria-label="Previous Background"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => {
              onTogglePlay();
              soundEngine.playUiClick();
            }}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/90 hover:text-black flex items-center justify-center transition-all text-white"
            title={isPlaying ? 'Pause Playback / Slideshow' : 'Play / Resume Playback'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          {hasPlaylist && playlistCount > 1 && onPlaylistNext && (
            <button
              onClick={() => {
                soundEngine.playUiClick();
                onPlaylistNext();
              }}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/90 hover:text-black flex items-center justify-center transition-all text-white"
              title="Next Background in Loop"
              aria-label="Next Background"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          {isVideoMedia && (
            <button
              onClick={() => {
                onToggleMute();
                soundEngine.playUiClick();
              }}
              onMouseEnter={() => soundEngine.playUiHover()}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                isMuted
                  ? 'bg-white/10 text-rose-300 hover:bg-white/20'
                  : 'bg-white/10 text-white hover:bg-white/90 hover:text-black'
              }`}
              title={isMuted ? 'Unmute Video Audio' : 'Mute Video Audio'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {isExpanded && (
          <div className="pt-2 border-t border-white/10 flex flex-col gap-3 px-0.5 animate-fade-in text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-mono tracking-wider text-white/45">
                  {hasPlaylist ? 'Active Loop Slide' : 'Active Motion Artwork'}
                </p>
                <p className="text-xs font-semibold text-white truncate">{title}</p>
              </div>
              {hasPlaylist && onOpenPlaylistModal && (
                <button
                  onClick={onOpenPlaylistModal}
                  className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[10px] font-bold shrink-0 transition-colors"
                >
                  Edit Loop
                </button>
              )}
            </div>

            {isVideoMedia && (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-neutral-300">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="w-3 h-3 text-violet-300" />
                      <span>Video Audio</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isMuted && fxActive && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onToggleMute();
                          }}
                          className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[9px] font-bold hover:bg-violet-500/30 transition-colors"
                        >
                          Unmute to hear FX
                        </button>
                      )}
                      <span className="font-mono text-[10px] text-neutral-400">
                        {isMuted ? 'Muted' : `${Math.round(volume * 100)}%`}
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={e => onVolumeChange(parseFloat(e.target.value))}
                    className="w-full accent-violet-400 cursor-pointer h-1.5 bg-white/15 rounded-lg"
                  />
                </div>

                {!isDriveEmbed && (
                  <div className="pt-2 border-t border-white/10">
                    <AudioFxControls
                      fx={audioFx}
                      onChange={onAudioFxChange}
                      accent="violet"
                      compact
                      title="Video Audio FX"
                      speedOnly={isYouTubeMedia}
                      limitationNote={limitationNote}
                    />
                  </div>
                )}

                {isDriveEmbed && limitationNote && (
                  <p className="text-[10px] leading-relaxed text-amber-200/85 bg-amber-500/10 border border-amber-400/25 rounded-xl px-2.5 py-1.5">
                    {limitationNote}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
