'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Lock,
  Loader2,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import { useOptionalMDXContext } from '@/components/MDXContext';
import { loadYouTubeIframeApi, type YTPlayerInstance } from '@/lib/media/youtube-loader';

interface ProtectedVideoProps {
  videoId?: string;
  youtubeId?: string;
  title?: string;
}

const WATERMARK_POSITIONS = [
  'top-11 left-4',
  'top-11 right-4',
  'bottom-16 left-4',
  'bottom-16 right-4',
  'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
];

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ProtectedVideo({
  videoId,
  youtubeId: directYouTubeId,
  title,
}: ProtectedVideoProps) {
  const mdxCtx = useOptionalMDXContext();
  const lessonSlug = mdxCtx?.topicId || '';

  const containerRef = React.useRef<HTMLDivElement>(null);
  const mountRef = React.useRef<HTMLDivElement>(null);
  const ytPlayerRef = React.useRef<YTPlayerInstance | null>(null);
  const htmlVideoRef = React.useRef<HTMLVideoElement>(null);

  const [resolvedProvider, setResolvedProvider] = React.useState<'YOUTUBE' | 'STREAM' | null>(
    directYouTubeId ? 'YOUTUBE' : null
  );
  const [resolvedYouTubeId, setResolvedYouTubeId] = React.useState<string | null>(
    directYouTubeId || null
  );
  const [streamUrl, setStreamUrl] = React.useState<string | null>(null);
  const [resolvedTitle, setResolvedTitle] = React.useState<string>(title || 'Video protegido');
  const [watermarkText, setWatermarkText] = React.useState<string>('Emanuel.P · Uso exclusivo');
  const [loading, setLoading] = React.useState(Boolean(!directYouTubeId));
  const [blocked, setBlocked] = React.useState<{
    message: string;
    reason?: string;
    courseSlug?: string;
  } | null>(null);

  // Playback state
  const [playerState, setPlayerState] = React.useState<'idle' | 'playing' | 'paused' | 'ended'>(
    'idle'
  );
  const [playerReady, setPlayerReady] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [playbackRate, setPlaybackRate] = React.useState(1);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [wmIndex, setWmIndex] = React.useState(0);
  const [wmClock, setWmClock] = React.useState('');

  // Resolve protected video reference via server-side access check
  React.useEffect(() => {
    if (directYouTubeId) {
      return;
    }

    if (!videoId) {
      Promise.resolve().then(() => {
        setBlocked({ message: 'Video no especificado.' });
        setLoading(false);
      });
      return;
    }

    let cancelled = false;
    const qs = new URLSearchParams({ videoId });
    if (lessonSlug) qs.set('lessonSlug', lessonSlug);

    fetch(`/api/media/video-token?${qs.toString()}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setBlocked({
            message: json.error || 'No tenés acceso a este video.',
            reason: json.reason,
            courseSlug: json.courseSlug,
          });
          setResolvedProvider(null);
          setResolvedYouTubeId(null);
          setStreamUrl(null);
          return;
        }

        setBlocked(null);
        setWatermarkText(json.watermarkText || 'Emanuel.P · Uso exclusivo');
        if (!title && json.title) {
          setResolvedTitle(json.title);
        }

        if (json.provider === 'YOUTUBE' && json.youtubeId) {
          setResolvedProvider('YOUTUBE');
          setResolvedYouTubeId(String(json.youtubeId));
          setStreamUrl(null);
        } else if (json.streamUrl) {
          setResolvedProvider('STREAM');
          setStreamUrl(String(json.streamUrl));
          setResolvedYouTubeId(null);
        } else {
          setBlocked({ message: 'No se pudo resolver la fuente de video.' });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBlocked({ message: 'No se pudo cargar el reproductor protegido.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [videoId, directYouTubeId, lessonSlug, title]);

  // Mount hardened YouTube IFrame Player via API (youtube-nocookie.com, zero native chrome)
  React.useEffect(() => {
    if (resolvedProvider !== 'YOUTUBE' || !resolvedYouTubeId) return;
    const hostEl = mountRef.current;
    if (!hostEl) return;

    let cancelled = false;
    const playerContainer = document.createElement('div');
    playerContainer.className = 'w-full h-full';
    hostEl.innerHTML = '';
    hostEl.appendChild(playerContainer);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const player = new YT.Player(playerContainer, {
          host: 'https://www.youtube-nocookie.com',
          videoId: resolvedYouTubeId,
          width: '100%',
          height: '100%',
          playerVars: {
            controls: 0,
            modestbranding: 1,
            rel: 0,
            fs: 0,
            disablekb: 1,
            iv_load_policy: 3,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              ytPlayerRef.current = ev.target;
              setPlayerReady(true);
              const d = ev.target.getDuration();
              if (d > 0) setDuration(d);
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const s = ev.data;
              if (s === YT.PlayerState.PLAYING) {
                setPlayerState('playing');
                const d = ev.target.getDuration();
                if (d > 0) setDuration(d);
              } else if (s === YT.PlayerState.PAUSED) {
                setPlayerState('paused');
              } else if (s === YT.PlayerState.ENDED) {
                setPlayerState('ended');
              }
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setBlocked({ message: 'No se pudo inicializar el reproductor protegido.' });
        }
      });

    return () => {
      cancelled = true;
      setPlayerReady(false);
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // ignore teardown errors
      }
      ytPlayerRef.current = null;
      hostEl.innerHTML = '';
    };
  }, [resolvedProvider, resolvedYouTubeId]);

  // Poll playback progress cleanly while YouTube video is playing
  React.useEffect(() => {
    if (resolvedProvider !== 'YOUTUBE' || playerState !== 'playing') return;
    const id = window.setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const cur = p.getCurrentTime();
        const dur = p.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      } catch {
        // player not ready
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [resolvedProvider, playerState]);

  // Moving dynamic watermark (deters screen recording / sharing screenshots)
  React.useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setWmClock(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
    };
    Promise.resolve().then(updateClock);
    const posInterval = window.setInterval(() => {
      setWmIndex((i) => (i + 1) % WATERMARK_POSITIONS.length);
      updateClock();
    }, 18000);
    return () => window.clearInterval(posInterval);
  }, []);

  // Track fullscreen on the OUTER wrapper so shield + watermark persist in fullscreen
  React.useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement === containerRef.current));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = () => {
    if (resolvedProvider === 'YOUTUBE') {
      const p = ytPlayerRef.current;
      if (!p || !playerReady) return;
      if (playerState === 'playing') {
        p.pauseVideo();
      } else {
        if (playerState === 'ended') {
          p.seekTo(0, true);
        }
        p.playVideo();
      }
      return;
    }

    const v = htmlVideoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const toggleMute = () => {
    if (resolvedProvider === 'YOUTUBE') {
      const p = ytPlayerRef.current;
      if (!p || !playerReady) return;
      if (p.isMuted()) {
        p.unMute();
        setMuted(false);
      } else {
        p.mute();
        setMuted(true);
      }
      return;
    }

    const v = htmlVideoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (!Number.isFinite(next)) return;
    setCurrentTime(next);

    if (resolvedProvider === 'YOUTUBE') {
      const p = ytPlayerRef.current;
      if (p && playerReady) p.seekTo(next, true);
      return;
    }

    const v = htmlVideoRef.current;
    if (v) v.currentTime = next;
  };

  const handleRateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = Number(e.target.value);
    setPlaybackRate(next);
    if (resolvedProvider === 'YOUTUBE') {
      const p = ytPlayerRef.current;
      if (p && playerReady) p.setPlaybackRate(next);
      return;
    }
    const v = htmlVideoRef.current;
    if (v) v.playbackRate = next;
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement === container) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen errors
    }
  };

  if (loading) {
    return (
      <div className="my-6 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] aspect-video flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
        <span>Verificando acceso y cargando video protegido...</span>
      </div>
    );
  }

  if (blocked || (!resolvedYouTubeId && !streamUrl)) {
    return (
      <div className="my-6 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-8 text-center space-y-3">
        <div className="inline-flex p-3 rounded-2xl bg-[var(--border)] text-[var(--accent)]">
          <Lock className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-extrabold text-[var(--text-primary)]">{resolvedTitle}</h4>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
          {blocked?.message ||
            'Este video está protegido y solo puede verse dentro de la plataforma.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {blocked?.reason === 'AUTH_REQUIRED' && (
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
            >
              Iniciar sesión
            </Link>
          )}
          {blocked?.courseSlug && (
            <Link
              href={`/cursos/${blocked.courseSlug}`}
              className="px-4 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
            >
              Ver acceso al curso
            </Link>
          )}
        </div>
      </div>
    );
  }

  const showCurtain = playerState !== 'playing';

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="my-6 rounded-2xl overflow-hidden border border-[var(--glass-border)] bg-black shadow-md select-none relative flex flex-col"
    >
      {/* Top title & protection pill */}
      <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between gap-2 px-4 py-2.5 bg-gradient-to-b from-black/85 to-transparent pointer-events-none">
        <span className="text-xs font-bold text-white/95 truncate">{resolvedTitle}</span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 border border-white/15 text-[10px] font-bold text-emerald-300 shrink-0">
          <ShieldCheck className="h-3 w-3" />
          Protegido
        </span>
      </div>

      {/* Media viewport */}
      <div className="relative w-full aspect-video bg-black overflow-hidden">
        {resolvedProvider === 'YOUTUBE' ? (
          <div
            ref={mountRef}
            className="w-full h-full pointer-events-none select-none [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0"
          />
        ) : (
          <video
            ref={htmlVideoRef}
            src={streamUrl || undefined}
            controls={false}
            controlsList="nodownload noremoteplayback noplaybackrate"
            disablePictureInPicture
            disableRemotePlayback
            playsInline
            preload="metadata"
            draggable={false}
            onPlay={() => setPlayerState('playing')}
            onPause={() => setPlayerState('paused')}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              setDuration(el.duration || 0);
              el.playbackRate = playbackRate;
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setPlayerState('ended')}
            className="w-full h-full block bg-black"
          />
        )}

        {/* Anti-click / anti-right-click transparent shield over the iframe */}
        <div
          onClick={togglePlay}
          onDoubleClick={() => void toggleFullscreen()}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute inset-0 z-10 cursor-pointer"
        />

        {/* Clean opaque curtain on idle/paused/ended hides YouTube title, share, watch-on-YT and related videos */}
        {showCurtain && (
          <div
            onClick={togglePlay}
            onContextMenu={(e) => e.preventDefault()}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/92 backdrop-blur-[2px] cursor-pointer px-4 sm:px-6 text-center"
          >
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shadow-xl transition-transform hover:scale-105">
              {playerState === 'ended' ? (
                <RotateCcw className="h-5 w-5 sm:h-7 sm:w-7" />
              ) : (
                <Play className="h-5 w-5 sm:h-7 sm:w-7 ml-0.5" />
              )}
            </div>
            <div className="space-y-0.5 max-w-md">
              <div className="text-sm font-extrabold text-white">{resolvedTitle}</div>
              <div className="text-[11px] text-white/60">
                {playerState === 'ended'
                  ? 'Clase finalizada · Hacé clic para volver a ver'
                  : playerState === 'paused'
                    ? 'Video en pausa · Hacé clic para continuar'
                    : resolvedProvider === 'YOUTUBE' && !playerReady
                      ? 'Preparando reproductor...'
                      : 'Hacé clic para reproducir'}
              </div>
            </div>
          </div>
        )}

        {/* Dynamic moving watermark (stays visible even in fullscreen) */}
        <div
          className={`pointer-events-none select-none z-30 absolute transition-all duration-700 ${WATERMARK_POSITIONS[wmIndex]}`}
        >
          <div className="px-2.5 py-1 rounded-md bg-black/30 backdrop-blur-[1px] text-[11px] font-mono font-semibold text-white/45 drop-shadow">
            {watermarkText} {wmClock ? `· ${wmClock}` : ''}
          </div>
        </div>
      </div>

      {/* Custom controls bar (no link to YouTube, no download button) */}
      <div className="relative z-30 px-3 py-2.5 bg-slate-950 border-t border-white/10 flex flex-wrap items-center gap-2.5 text-white text-xs">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playerState === 'playing' ? 'Pausar' : 'Reproducir'}
          className="p-1.5 rounded-lg hover:bg-white/10"
        >
          {playerState === 'playing' ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
        </button>

        <span className="font-mono text-[11px] text-white/80 shrink-0 w-[86px]">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>

        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.5}
          value={currentTime}
          onChange={handleSeek}
          aria-label="Progreso del video"
          className="order-first basis-full sm:order-none sm:basis-auto sm:flex-1 min-w-0 accent-indigo-500 h-1.5 cursor-pointer"
        />

        <select
          value={playbackRate}
          onChange={handleRateChange}
          aria-label="Velocidad de reproducción"
          className="ml-auto sm:ml-0 bg-slate-900 border border-white/20 rounded-md px-1.5 py-1 text-[11px] font-mono text-white"
        >
          <option value={0.75}>0.75x</option>
          <option value={1}>1x</option>
          <option value={1.25}>1.25x</option>
          <option value={1.5}>1.5x</option>
          <option value={2}>2x</option>
        </select>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Activar sonido' : 'Silenciar'}
          className="p-1.5 rounded-lg hover:bg-white/10"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          className="p-1.5 rounded-lg hover:bg-white/10"
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
