import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  CaptionsOff,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  extractYoutubeId,
  formatVideoTime,
  getYoutubeCustomEmbedUrl,
  getYoutubeThumbnailUrl,
} from '../../utils/youtube';

const SUBTITLE_PREF_KEY = 'mt_youtube_cc_enabled_v1';

function readSubtitlePref(): boolean {
  try {
    return localStorage.getItem(SUBTITLE_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeSubtitlePref(enabled: boolean): void {
  try {
    localStorage.setItem(SUBTITLE_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  loadModule?: (moduleName: string) => void;
  unloadModule?: (moduleName: string) => void;
  setOption?: (moduleName: string, option: string, value: unknown) => void;
  getOption?: (moduleName: string, option: string) => unknown;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onApiChange?: (event: { target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace | null> | null = null;

function loadYoutubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace | null>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      resolve(window.YT?.Player ? window.YT : null);
    }, 8000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof prevCallback === 'function') {
        prevCallback();
      }
      resolve(window.YT ?? null);
    };

    if (!document.querySelector('script[data-yt-iframe-api="true"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.ytIframeApi = 'true';
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface ProtectedYoutubePlayerProps {
  youtubeUrl: string;
  title: string;
}

export function ProtectedYoutubePlayer({ youtubeUrl, title }: ProtectedYoutubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const videoId = useMemo(() => extractYoutubeId(youtubeUrl), [youtubeUrl]);
  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const embedUrl = useMemo(
    () => getYoutubeCustomEmbedUrl(youtubeUrl, origin),
    [youtubeUrl, origin]
  );
  const thumbnailUrl = useMemo(() => getYoutubeThumbnailUrl(youtubeUrl), [youtubeUrl]);

  const [isReady, setIsReady] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(() => readSubtitlePref());
  const subtitlesEnabledRef = useRef<boolean>(subtitlesEnabled);
  subtitlesEnabledRef.current = subtitlesEnabled;

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isFallbackFullscreen, setIsFallbackFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const hideControlsTimerRef = useRef<number | null>(null);

  const isFullscreen = isNativeFullscreen || isFallbackFullscreen;

  const sendPostMessageCommand = useCallback((func: string, args: unknown[] = []) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        'https://www.youtube.com'
      );
    } catch {
      // Ignore cross-origin messaging errors
    }
  }, []);

  const applySubtitlePreference = useCallback(
    (player: YTPlayerInstance | null, enabled: boolean) => {
      if (player) {
        try {
          if (enabled) {
            player.loadModule?.('captions');
            const trackList = player.getOption?.('captions', 'tracklist');
            if (Array.isArray(trackList) && trackList.length > 0) {
              const typedTracks = trackList as Array<{ languageCode?: string }>;
              const preferred =
                typedTracks.find((t) => t.languageCode?.toLowerCase().startsWith('en')) ??
                typedTracks[0];
              if (preferred) {
                player.setOption?.('captions', 'track', preferred);
              }
            }
          } else {
            player.setOption?.('captions', 'track', {});
            player.unloadModule?.('captions');
          }
          return;
        } catch {
          // Fall through to postMessage commands
        }
      }
      sendPostMessageCommand(enabled ? 'loadModule' : 'unloadModule', ['captions']);
      if (!enabled) {
        sendPostMessageCommand('setOption', ['captions', 'track', {}]);
      }
    },
    [sendPostMessageCommand]
  );

  // Reset local playback state when switching to a different video
  useEffect(() => {
    setIsReady(false);
    setHasStarted(false);
    setIsPlaying(false);
    setIsEnded(false);
    setIsMuted(false);
    setCurrentTime(0);
    setDuration(0);
    setControlsVisible(true);
  }, [videoId]);

  // Attach YouTube IFrame Player API to the mounted iframe
  useEffect(() => {
    if (!videoId || !iframeRef.current) return;

    let cancelled = false;
    let instance: YTPlayerInstance | null = null;

    loadYoutubeIframeApi().then((YT) => {
      if (cancelled || !YT?.Player || !iframeRef.current) return;
      try {
        instance = new YT.Player(iframeRef.current, {
          events: {
            onReady: (event) => {
              if (cancelled) return;
              playerRef.current = event.target;
              setIsReady(true);
              const d = event.target.getDuration();
              if (Number.isFinite(d) && d > 0) {
                setDuration(d);
              }
              setIsMuted(Boolean(event.target.isMuted()));
              applySubtitlePreference(event.target, subtitlesEnabledRef.current);
            },
            onApiChange: (event) => {
              if (cancelled) return;
              applySubtitlePreference(event.target, subtitlesEnabledRef.current);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                setHasStarted(true);
                setIsPlaying(true);
                setIsEnded(false);
                const d = event.target.getDuration();
                if (Number.isFinite(d) && d > 0) setDuration(d);
                applySubtitlePreference(event.target, subtitlesEnabledRef.current);
              } else if (state === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
                setControlsVisible(true);
              } else if (state === YT.PlayerState.ENDED) {
                setIsPlaying(false);
                setIsEnded(true);
                setControlsVisible(true);
              } else if (state === YT.PlayerState.BUFFERING) {
                setHasStarted(true);
              }
            },
          },
        });
        playerRef.current = instance;
      } catch {
        // Fallback postMessage commands remain functional
      }
    });

    return () => {
      cancelled = true;
      if (instance) {
        try {
          instance.destroy();
        } catch {
          // Ignore destroy race conditions on unmount
        }
      }
      playerRef.current = null;
    };
  }, [applySubtitlePreference, videoId]);

  // Poll video current time while playing
  useEffect(() => {
    if (!isPlaying) return;
    const intervalId = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const cur = player.getCurrentTime();
        const dur = player.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      } catch {
        // Ignore transient API reads
      }
    }, 400);
    return () => window.clearInterval(intervalId);
  }, [isPlaying]);

  // Listen for native fullscreen state changes
  useEffect(() => {
    function handleFullscreenChange() {
      const fsEl =
        document.fullscreenElement ??
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement ??
        null;
      setIsNativeFullscreen(Boolean(fsEl && containerRef.current && fsEl === containerRef.current));
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Lock page scroll during fallback fullscreen & support Escape to exit
  useEffect(() => {
    if (!isFallbackFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsFallbackFullscreen(false);
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isFallbackFullscreen]);

  const scheduleHideControls = useCallback(() => {
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
    }
    setControlsVisible(true);
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
    };
  }, []);

  const handleTogglePlay = useCallback(() => {
    const player = playerRef.current;

    if (isPlaying) {
      if (player && isReady) {
        player.pauseVideo();
      } else {
        sendPostMessageCommand('pauseVideo');
      }
      setIsPlaying(false);
      setControlsVisible(true);
      return;
    }

    // Play or replay from beginning if ended
    if (isEnded) {
      if (player && isReady) {
        player.seekTo(0, true);
        player.playVideo();
      } else {
        sendPostMessageCommand('seekTo', [0, true]);
        sendPostMessageCommand('playVideo');
      }
      setCurrentTime(0);
      setIsEnded(false);
    } else if (player && isReady) {
      player.playVideo();
    } else {
      sendPostMessageCommand('playVideo');
    }

    setHasStarted(true);
    setIsPlaying(true);
    scheduleHideControls();
  }, [isEnded, isPlaying, isReady, scheduleHideControls, sendPostMessageCommand]);

  const handleToggleMute = useCallback(() => {
    const player = playerRef.current;
    const nextMuted = !isMuted;
    if (player && isReady) {
      if (nextMuted) {
        player.mute();
      } else {
        player.unMute();
      }
    } else {
      sendPostMessageCommand(nextMuted ? 'mute' : 'unMute');
    }
    setIsMuted(nextMuted);
  }, [isMuted, isReady, sendPostMessageCommand]);

  const handleToggleSubtitles = useCallback(() => {
    const nextEnabled = !subtitlesEnabledRef.current;
    subtitlesEnabledRef.current = nextEnabled;
    setSubtitlesEnabled(nextEnabled);
    writeSubtitlePref(nextEnabled);
    const player = isReady ? playerRef.current : null;
    applySubtitlePreference(player, nextEnabled);
    if (nextEnabled) {
      window.setTimeout(() => {
        if (subtitlesEnabledRef.current && playerRef.current) {
          applySubtitlePreference(playerRef.current, true);
        }
      }, 250);
    }
  }, [applySubtitlePreference, isReady]);

  const handleSeek = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextTime = Number(e.target.value);
      if (!Number.isFinite(nextTime)) return;
      setCurrentTime(nextTime);
      const player = playerRef.current;
      if (player && isReady) {
        player.seekTo(nextTime, true);
      } else {
        sendPostMessageCommand('seekTo', [nextTime, true]);
      }
    },
    [isReady, sendPostMessageCommand]
  );

  const handleToggleFullscreen = useCallback(async () => {
    const container = containerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!container) return;

    if (isNativeFullscreen) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else {
          const doc = document as Document & { webkitExitFullscreen?: () => void };
          doc.webkitExitFullscreen?.();
        }
      } catch {
        // Ignore exit error
      }
      setIsNativeFullscreen(false);
      setIsFallbackFullscreen(false);
      return;
    }

    if (isFallbackFullscreen) {
      setIsFallbackFullscreen(false);
      return;
    }

    try {
      if (container.requestFullscreen) {
        await container.requestFullscreen();
        setIsNativeFullscreen(true);
        return;
      }
      if (container.webkitRequestFullscreen) {
        await container.webkitRequestFullscreen();
        setIsNativeFullscreen(true);
        return;
      }
    } catch {
      // Fall back to viewport-filling fullscreen container (e.g. inside sandboxed iframes)
    }
    setIsFallbackFullscreen(true);
  }, [isFallbackFullscreen, isNativeFullscreen]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void handleToggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleToggleSubtitles();
      }
    },
    [handleToggleFullscreen, handleToggleMute, handleTogglePlay, handleToggleSubtitles]
  );

  if (!embedUrl || !videoId) {
    return (
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-black aspect-video shadow-2xl">
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-400 p-6 text-center">
          <VideoOff className="h-8 w-8 text-zinc-400" />
          <p className="text-[15px] font-medium text-zinc-300">
            Invalid YouTube video URL
          </p>
          <p className="text-[13px] text-zinc-400">
            Contact an admin to update the video link for this trick.
          </p>
        </div>
      </div>
    );
  }

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const showBar = !isPlaying || controlsVisible;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={() => {
        if (isPlaying) scheduleHideControls();
      }}
      onMouseLeave={() => {
        if (isPlaying) setControlsVisible(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`Video player: ${title}`}
      className={
        isFallbackFullscreen
          ? 'fixed inset-0 z-[100] bg-black flex items-center justify-center select-none focus:outline-none'
          : isNativeFullscreen
            ? 'relative h-full w-full bg-black flex items-center justify-center select-none focus:outline-none'
            : 'relative overflow-hidden rounded-2xl border border-zinc-800 bg-black aspect-video shadow-2xl select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60'
      }
    >
      {/* Underlying YouTube IFrame — native controls disabled and pointer events blocked */}
      <iframe
        key={videoId}
        ref={iframeRef}
        src={embedUrl}
        title={title}
        tabIndex={-1}
        aria-hidden="true"
        className={`pointer-events-none select-none ${
          isFullscreen ? 'h-full w-full max-h-screen aspect-video' : 'h-full w-full'
        }`}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />

      {/* Pre-play Poster Cover so YouTube's initial header/share UI is never shown */}
      {!hasStarted && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[5] bg-[#09090B] pointer-events-none"
        >
          {thumbnailUrl && (
            <img
              src={thumbnailUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-55"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/60" />
        </div>
      )}

      {/* Transparent Protective Shield covering 100% of the video so users cannot click YouTube's Share/Logo/Watch Later buttons */}
      <div
        data-testid="video-interaction-shield"
        role="button"
        tabIndex={-1}
        aria-label={isPlaying ? 'Tap screen to pause video' : 'Tap screen to play video'}
        onClick={handleTogglePlay}
        onDoubleClick={() => void handleToggleFullscreen()}
        onContextMenu={(e) => e.preventDefault()}
        className={`absolute inset-0 z-10 cursor-pointer flex items-center justify-center transition-colors duration-200 ${
          hasStarted && !isPlaying ? 'bg-black/35' : 'bg-transparent'
        }`}
      >
        {/* Center Play / Replay Indicator when not playing */}
        {!isPlaying && (
          <span className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/95 text-zinc-950 shadow-xl shadow-black/50 transition-transform hover:scale-105">
            {isEnded ? (
              <RotateCcw className="h-7 w-7 sm:h-8 sm:w-8" />
            ) : (
              <Play className="h-7 w-7 sm:h-8 sm:w-8 fill-zinc-950 ml-1" />
            )}
          </span>
        )}
      </div>

      {/* Custom Control Bar (Play/Pause, Seek, Mute, Fullscreen — completely independent of YouTube UI) */}
      <div
        data-testid="custom-video-controls"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 sm:px-4 pb-3 pt-6 sm:pb-3.5 sm:pt-8 transition-opacity duration-200 ${
          showBar ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek / Progress Track */}
        <div className="mb-2 sm:mb-2.5 flex items-center">
          <div className="relative flex w-full items-center h-4">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-700/80">
              <div
                className="h-full rounded-full bg-emerald-400 transition-[width] duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.5}
              value={duration > 0 ? currentTime : 0}
              disabled={duration <= 0}
              onChange={handleSeek}
              aria-label="Video playback position"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
            />
          </div>
        </div>

        {/* Bottom Controls Row */}
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            {/* Custom Play / Pause Button */}
            <button
              type="button"
              data-testid="custom-play-pause-btn"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 sm:gap-2 rounded-lg bg-emerald-500 px-2.5 sm:px-3 text-[13px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-zinc-950" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-zinc-950" />
                  <span>{isEnded ? 'Replay' : 'Play'}</span>
                </>
              )}
            </button>

            {/* Custom Mute / Unmute Button */}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900/80 text-zinc-200 hover:border-zinc-500 hover:text-white transition-colors shrink-0"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {/* Time Counter */}
            <span className="font-mono text-xs sm:text-[13px] tabular-nums text-zinc-300 truncate">
              {formatVideoTime(currentTime)}
              <span className="mx-1 text-zinc-400">/</span>
              {duration > 0 ? formatVideoTime(duration) : '--:--'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Custom YouTube Subtitle (CC) Toggle Button */}
            <button
              type="button"
              data-testid="custom-subtitle-btn"
              onClick={handleToggleSubtitles}
              aria-pressed={subtitlesEnabled}
              aria-label={subtitlesEnabled ? 'Turn off YouTube captions' : 'Turn on YouTube captions'}
              title={subtitlesEnabled ? 'Captions On (click to turn off)' : 'Captions Off (click to turn on)'}
              className={`inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-[13px] font-semibold transition-colors shrink-0 ${
                subtitlesEnabled
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                  : 'border-zinc-700/80 bg-zinc-900/80 text-zinc-300 hover:border-zinc-500 hover:text-white'
              }`}
            >
              {subtitlesEnabled ? (
                <Captions className="h-4 w-4" />
              ) : (
                <CaptionsOff className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Captions</span>
            </button>

            {/* Custom Fullscreen Button */}
            <button
              type="button"
              data-testid="custom-fullscreen-btn"
              onClick={() => void handleToggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900/80 px-2.5 sm:px-3 text-[13px] font-semibold text-zinc-100 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors shrink-0"
            >
              {isFullscreen ? (
                <>
                  <Minimize className="h-4 w-4" />
                  <span className="hidden sm:inline">Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize className="h-4 w-4" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
