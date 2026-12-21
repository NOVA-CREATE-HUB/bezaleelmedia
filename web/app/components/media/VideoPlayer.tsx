import { useState } from "react";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { Video } from "~/lib/api/schemas";

export function formatDuration(seconds: number | null | undefined): string | null {
  if (!seconds) return null;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * A video that costs nothing until it is wanted: the poster and a play
 * button first, the YouTube/Vimeo player or the file only after a click.
 * Keeps pages fast and sets no third-party cookies before the visitor asks.
 */
export function VideoPlayer({ video, sizes = "(min-width: 1400px) 1300px, 100vw", priority = false }: { video: Video; sizes?: string; priority?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const duration = formatDuration(video.duration_seconds);

  if (playing) {
    return (
      <div className="vplayer">
        {video.provider === "file" ? (
          <video data-track-video={video.id} src={video.url} controls autoPlay playsInline className="vplayer-media" poster={video.poster?.renditions.at(-1)?.url}>
            <track kind="captions" />
          </video>
        ) : (
          <iframe
            src={`${video.embed_url}${video.embed_url.includes("?") ? "&" : "?"}autoplay=1`}
            title={video.title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            className="vplayer-media"
          />
        )}
      </div>
    );
  }

  return (
    <button type="button" className="vplayer vplayer-cover group" data-track="video" data-track-video={video.id} onClick={() => setPlaying(true)}>
      {video.poster ? <ResponsiveImage image={{ ...video.poster, alt: "" }} sizes={sizes} priority={priority} className="vplayer-media object-cover" /> : null}
      <span className="vplayer-play" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </span>
      <span className="vplayer-meta">
        <span className="sr-only">Play </span>
        <span>{video.title}</span>
        {duration ? <span className="font-mono text-[12.5px] text-white/70">{duration}</span> : null}
      </span>
    </button>
  );
}
