const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts a validated 11-character YouTube video ID from standard URL formats:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 *
 * Returns null for invalid URLs or disallowed hosts/schemes.
 */
export function extractYoutubeId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Support bare 11-char ID if explicitly pasted? No, require valid URL to prevent unsafe strings.
  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    if (/^(www\.)?(youtube\.com|m\.youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let candidate: string | null = null;
  const pathSegments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = pathSegments[0] ?? null;
  } else {
    if (pathSegments[0] === 'watch') {
      candidate = parsed.searchParams.get('v');
    } else if (
      pathSegments[0] === 'embed' ||
      pathSegments[0] === 'shorts' ||
      pathSegments[0] === 'live' ||
      pathSegments[0] === 'v'
    ) {
      candidate = pathSegments[1] ?? null;
    } else if (parsed.searchParams.has('v')) {
      candidate = parsed.searchParams.get('v');
    }
  }

  if (!candidate || !YOUTUBE_ID_REGEX.test(candidate)) {
    return null;
  }

  return candidate;
}

export function getYoutubeEmbedUrl(rawUrl: string): string | null {
  const videoId = extractYoutubeId(rawUrl);
  if (!videoId) return null;
  return `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`;
}

/**
 * Builds a YouTube embed URL configured for custom external controls:
 * native controls, native fullscreen, keyboard shortcuts, and annotations are disabled,
 * while the JS Player API is enabled so custom Play/Pause/Seek/Fullscreen controls drive playback.
 */
export function getYoutubeCustomEmbedUrl(rawUrl: string, origin?: string): string | null {
  const videoId = extractYoutubeId(rawUrl);
  if (!videoId) return null;
  const params = new URLSearchParams({
    controls: '0',
    disablekb: '1',
    fs: '0',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
    playsinline: '1',
    enablejsapi: '1',
  });
  if (origin && /^https?:\/\//i.test(origin)) {
    params.set('origin', origin);
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function formatVideoTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '00:00';
  }
  const safe = Math.floor(totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function getYoutubeThumbnailUrl(rawUrl: string): string | null {
  const videoId = extractYoutubeId(rawUrl);
  if (!videoId) return null;
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

export function isValidYoutubeUrl(rawUrl: string): boolean {
  return extractYoutubeId(rawUrl) !== null;
}
