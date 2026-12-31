import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Maximize, Minimize, Pause, PictureInPicture2, Play, Volume2, VolumeX } from 'lucide-react';
import { formatDuration } from '../../utils/formatters';
import { classNames } from '../../utils/classNames';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title?: string;
  className?: string;
  onError?: (error: Error) => void;
  autoPlay?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  loop?: boolean;
  controls?: boolean;
  muted?: boolean;
  initialDurationSeconds?: number;
}

const controlClass = 'grid size-9 place-items-center rounded-full text-white hover:bg-white/20';
const PLAYBACK_SPEED_OPTIONS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  poster,
  title,
  className,
  onError,
  autoPlay = false,
  preload,
  loop = false,
  controls = true,
  muted = false,
  initialDurationSeconds,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const controlsTimeout = useRef<number>();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(muted);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => {
    if (initialDurationSeconds && isFinite(initialDurationSeconds) && initialDurationSeconds > 0) {
      return initialDurationSeconds * 1000; // Convert to milliseconds
    }
    return 0;
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentPlaybackRate, setCurrentPlaybackRate] = useState(1.0);
  const [isPipActive, setIsPipActive] = useState(false);
  const [showControls, setShowControls] = useState(false);
  // With preload disabled the first play gesture is what requests metadata.
  const [isLoading, setIsLoading] = useState(preload !== 'none');
  const [hasError, setHasError] = useState(false);

  // Function to load metadata when video loads
  const handleLoadedMetadata = useCallback(() => {
    if (videoRef.current) {
      const videoElementDuration = videoRef.current.duration;
      if (isFinite(videoElementDuration) && videoElementDuration > 0) {
        setDuration(videoElementDuration * 1000);
      }
      // If videoElementDuration is not valid, the duration state (potentially set by initialDurationSeconds)
      // will not be overwritten by an invalid value from the video element.
      setIsLoading(false);
    }
  }, []); // No dependency on initialDurationSeconds here.

  // Function to update current time during playback
  const handleTimeUpdate = useCallback(() => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime * 1000);
    }
  }, []);

  // Function to handle playback ending
  const handleEnded = useCallback(() => {
    setIsPlaying(false);
    if (loop && videoRef.current) {
      videoRef.current.play();
      setIsPlaying(true);
    }
  }, [loop]);

  // Function to handle video errors
  const handleError = useCallback(() => {
    setHasError(true);
    setIsLoading(false);
    if (onError) {
      onError(new Error('Failed to load video'));
    }
  }, [onError]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => setIsPlaying(false));
    } else {
      video.pause();
    }
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.volume === 0) {
      video.volume = 1;
      setVolume(1);
    }
    video.muted = !isMuted;
    setIsMuted(video.muted);
  }, [isMuted]);

  const handleSeek = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!videoRef.current) return;
    const time = Number(event.target.value);
    videoRef.current.currentTime = time / 1000;
    setCurrentTime(time);
  };

  // Function to change volume
  const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);

    if (videoRef.current) {
      videoRef.current.volume = newVolume;
      videoRef.current.muted = newVolume === 0;
      setIsMuted(newVolume === 0);
    }
  }, []);

  // Function to toggle fullscreen
  const toggleFullscreen = useCallback(() => {
    if (!videoRef.current) return;

    if (!document.fullscreenElement) {
      playerRef.current?.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch(err => {
        console.error('Error attempting to enable fullscreen:', err);
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      }).catch(err => {
        console.error('Error attempting to exit fullscreen:', err);
      });
    }
  }, []);

  // Function to change playback speed
  const changePlaybackSpeed = useCallback((rate: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      setCurrentPlaybackRate(rate);
    }
  }, []);

  // Function to toggle Picture-in-Picture mode
  const togglePictureInPicture = useCallback(async () => {
    if (!videoRef.current) return;

    if (!document.pictureInPictureEnabled || videoRef.current.disablePictureInPicture) {
      console.warn('Picture-in-Picture is not supported or is disabled for this video.');
      return;
    }

    try {
      if (document.pictureInPictureElement === videoRef.current) {
        await document.exitPictureInPicture();
      } else {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (error) {
      console.error('Error toggling Picture-in-Picture mode:', error);
    }
  }, []);

  // Handle fullscreen change
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === playerRef.current);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Handle Picture-in-Picture mode changes
  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    const handleEnterPip = () => setIsPipActive(true);
    const handleLeavePip = () => setIsPipActive(false);

    videoElement.addEventListener('enterpictureinpicture', handleEnterPip);
    videoElement.addEventListener('leavepictureinpicture', handleLeavePip);

    // Check initial PiP state
    if (document.pictureInPictureElement === videoElement) {
      setIsPipActive(true);
    }

    return () => {
      videoElement.removeEventListener('enterpictureinpicture', handleEnterPip);
      videoElement.removeEventListener('leavepictureinpicture', handleLeavePip);
    };
  }, []);

  // Set up event listeners on mount and clean up on unmount
  useEffect(() => {
    const videoElement = videoRef.current;

    if (videoElement) {
      videoElement.addEventListener('loadedmetadata', handleLoadedMetadata);
      videoElement.addEventListener('timeupdate', handleTimeUpdate);
      videoElement.addEventListener('ended', handleEnded);
      videoElement.addEventListener('error', handleError);

      return () => {
        videoElement.removeEventListener('loadedmetadata', handleLoadedMetadata);
        videoElement.removeEventListener('timeupdate', handleTimeUpdate);
        videoElement.removeEventListener('ended', handleEnded);
        videoElement.removeEventListener('error', handleError);
      };
    }
  }, [handleLoadedMetadata, handleTimeUpdate, handleEnded, handleError]);

  useEffect(() => {
    return () => { window.clearTimeout(controlsTimeout.current); };
  }, []);

  const handleMouseMove = () => {
    setShowControls(true);
    window.clearTimeout(controlsTimeout.current);
    controlsTimeout.current = window.setTimeout(() => setShowControls(false), 3000);
  };

  const pipSupported = !!(typeof document !== 'undefined' && document.pictureInPictureEnabled && videoRef.current && !videoRef.current.disablePictureInPicture);

  return (
    <div
      ref={playerRef}
      className={classNames(
        'group relative overflow-hidden rounded-lg bg-black',
        className || ''
      )}
      onMouseMove={handleMouseMove}
      onTouchStart={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        preload={preload}
        className="h-full w-full object-contain"
        autoPlay={autoPlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        muted={muted}
        playsInline
        onClick={togglePlay}
      />

      {/* Title overlay (if provided) */}
      {title && (
        <div className="absolute left-0 right-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
        </div>
      )}

      {/* Loading spinner */}
      {isLoading && !hasError && (
        <div role="status" aria-label="Loading video" className="absolute inset-0 flex items-center justify-center bg-black/20">
          <div className="h-16 w-16 animate-spin rounded-full border-4 border-primary-500 border-t-transparent"></div>
        </div>
      )}

      {/* Error message */}
      {hasError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 p-4 text-center">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-12 w-12 text-red-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="mt-2 text-lg font-medium text-white">Failed to load video</p>
          <p className="text-sm text-neutral-300">
            The video might be corrupted or no longer available.
          </p>
        </div>
      )}

      {/* Play and pause remain reachable even when autoplay was blocked. */}
      {!isLoading && !hasError && (
        <button
          type="button"
          className={classNames(
            'absolute inset-0 flex items-center justify-center text-white transition-opacity',
            isPlaying ? 'opacity-0 focus-visible:opacity-100' : 'bg-black/20'
          )}
          aria-label={isPlaying ? 'Pause video' : 'Play video'}
          onClick={togglePlay}
        >
          <span className="grid size-12 place-items-center rounded-full bg-black/65">
            {isPlaying ? <Pause size={23} aria-hidden /> : <Play className="ml-1" size={23} aria-hidden />}
          </span>
        </button>
      )}

      {controls && !hasError && !isLoading && (
        <div
          className={classNames(
            'pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-2 pb-1 pt-3 text-white transition-opacity focus-within:opacity-100 sm:px-3',
            showControls || !isPlaying ? 'opacity-100' : 'opacity-0'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-1">
            <span className="text-xs tabular-nums">{formatDuration(currentTime)} / {formatDuration(duration)}</span>
            <div className="pointer-events-auto flex items-center">
              <button
                type="button"
                onClick={toggleMute}
                className={controlClass}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? <VolumeX size={17} aria-hidden /> : <Volume2 size={17} aria-hidden />}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min="0"
                max="1"
                step="0.01"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="mr-2 hidden h-6 w-14 cursor-pointer accent-primary-500 sm:block"
              />
              <select
                aria-label="Playback speed"
                title="Playback speed"
                value={currentPlaybackRate}
                onChange={event => changePlaybackSpeed(Number(event.target.value))}
                className="h-9 cursor-pointer appearance-none rounded-lg border-none bg-transparent bg-none px-1 py-0 text-center text-xs text-white hover:bg-white/20"
              >
                {PLAYBACK_SPEED_OPTIONS.map(rate => (
                  <option key={rate} value={rate} className="bg-neutral-900 text-white">{rate}×</option>
                ))}
              </select>
              {pipSupported && (
                <button type="button" onClick={togglePictureInPicture} className={controlClass}
                  aria-label={isPipActive ? 'Exit picture-in-picture' : 'Enter picture-in-picture'}>
                  <PictureInPicture2 size={17} aria-hidden />
                </button>
              )}
              {document.fullscreenEnabled && (
                <button type="button" onClick={toggleFullscreen} className={controlClass}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>
                  {isFullscreen ? <Minimize size={17} aria-hidden /> : <Maximize size={17} aria-hidden />}
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            aria-label="Seek video"
            aria-valuetext={formatDuration(currentTime)}
            min={0}
            max={duration || 1}
            step={100}
            disabled={!duration}
            value={Math.min(duration, currentTime)}
            onChange={handleSeek}
            className="pointer-events-auto block h-5 w-full cursor-pointer accent-primary-500"
          />
        </div>
      )}
    </div>
  );
};

export default VideoPlayer;
