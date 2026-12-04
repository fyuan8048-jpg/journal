import { Volume2, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface AudioUnlockBannerProps {
  onDismiss: () => void;
  onEnableAudio: () => void;
  liftForCenterDock?: boolean;
}

export const AudioUnlockBanner: React.FC<AudioUnlockBannerProps> = ({
  onDismiss,
  onEnableAudio,
  liftForCenterDock = false,
}) => {
  return (
    <div
      className={`fixed ${
        liftForCenterDock ? 'bottom-[10.5rem] sm:bottom-20' : 'bottom-20 sm:bottom-6'
      } inset-x-0 z-40 flex justify-center px-4 pointer-events-none`}
    >
      <div className="pointer-events-auto max-w-md sm:max-w-sm w-full px-4 py-3 rounded-2xl bg-neutral-950/80 border border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.6)] backdrop-blur-2xl text-white flex flex-col sm:flex-row items-center justify-between gap-3 animate-sheet-up">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300 shrink-0">
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>Enable Spatial Clock Audio?</span>
              <Sparkles className="w-3 h-3 text-emerald-300" />
            </h4>
            <p className="text-[11px] text-neutral-400">
              Sync ticking chronometer &amp; ambient soundscape.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            onClick={() => {
              soundEngine.init(true);
              soundEngine.setClockMuted(false);
              soundEngine.playTick();
              onEnableAudio();
            }}
            className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap"
          >
            Enable
          </button>
          <button
            onClick={() => {
              onDismiss();
            }}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white text-xs font-semibold transition-colors"
          >
            Mute
          </button>
        </div>
      </div>
    </div>
  );
};
