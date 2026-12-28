import { useCallback, useRef, useEffect, useMemo } from 'react';
import { useEditorStore } from '../store/editorStore';
import { createPlaybackClock, getPreviewAudioLayer } from '../utils/playback';

export function useVideoSync(videoRef: React.RefObject<HTMLVideoElement | null>) {
  const rafRef = useRef<number>(0);
  const lastPublishedTimeRef = useRef(-1);
  const noiseRef = useRef<{
    context: AudioContext;
    source: AudioBufferSourceNode;
    gain: GainNode;
  } | null>(null);
  const setCurrentTime = useEditorStore((s) => s.setCurrentTime);
  const setDuration = useEditorStore((s) => s.setDuration);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);
  const deletedRanges = useEditorStore((s) => s.deletedRanges);
  const editOperations = useEditorStore((s) => s.editOperations);
  const previewCuts = useEditorStore((s) => s.previewCuts && !s.previewSourceRange);
  const duration = useEditorStore((s) => s.duration);
  const clock = useMemo(() => createPlaybackClock(duration, deletedRanges, previewCuts), [duration, deletedRanges, previewCuts]);
  const seekTo = useEditorStore((s) => s.requestSeek);
  const seekRequest = useEditorStore((s) => s.seekRequest);
  const lastSeekRequestRef = useRef<typeof seekRequest>(null);
  const previewRangeEnd = useEditorStore((s) => s.previewRangeEnd);
  const clearPreviewRange = useEditorStore((s) => s.clearPreviewRange);

  const publishCurrentTime = useCallback(
    (time: number, force = false) => {
      if (!force && Math.abs(time - lastPublishedTimeRef.current) < 0.05) return;
      lastPublishedTimeRef.current = time;
      setCurrentTime(time);
    },
    [setCurrentTime],
  );

  const play = useCallback((video: HTMLVideoElement) => {
    void video.play().catch((error) => {
      // Opening another file or pausing can supersede a pending play().
      if (error.name === 'AbortError') return;
      clearPreviewRange();
      setIsPlaying(false);
      console.warn('Preview could not start', error);
    });
  }, [clearPreviewRange, setIsPlaying]);

  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      play(videoRef.current);
    } else {
      videoRef.current.pause();
    }
  }, [videoRef, play]);

  const ensureRoomTone = useCallback(() => {
    if (noiseRef.current) return noiseRef.current;

    const context = new AudioContext();
    const bufferSize = context.sampleRate * 2;
    const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
    const channel = buffer.getChannelData(0);
    let previous = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      previous = (previous + 0.02 * white) / 1.02;
      channel[i] = previous * 0.35;
    }

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();

    noiseRef.current = { context, source, gain };
    return noiseRef.current;
  }, []);

  const setRoomToneActive = useCallback(
    (active: boolean) => {
      if (!active) {
        if (noiseRef.current) noiseRef.current.gain.gain.value = 0;
        return;
      }

      const noise = ensureRoomTone();
      if (noise.context.state === 'suspended') {
        void noise.context.resume();
      }
      noise.gain.gain.value = 0.012;
    },
    [ensureRoomTone],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const syncPreviewFrame = () => {
      if (!video.paused && !video.ended) {
        const t = video.currentTime;
        if (previewRangeEnd !== null && t >= previewRangeEnd) {
          video.currentTime = previewRangeEnd;
          publishCurrentTime(previewRangeEnd, true);
          clearPreviewRange();
          video.pause();
          return;
        }
        const skippedTime = clock.seek(t, 'forward');

        if (skippedTime !== t) {
          const nextTime = Math.min(skippedTime, previewRangeEnd ?? skippedTime);
          video.currentTime = nextTime;
          publishCurrentTime(nextTime, true);
          if (previewRangeEnd !== null && nextTime >= previewRangeEnd) {
            clearPreviewRange();
            video.pause();
            return;
          }
          rafRef.current = requestAnimationFrame(syncPreviewFrame);
          return;
        }

        const audioLayer = getPreviewAudioLayer(t, editOperations, previewCuts);
        video.muted = audioLayer === 'mute' || audioLayer === 'room-tone';
        setRoomToneActive(audioLayer === 'room-tone');

        publishCurrentTime(t);
      }

      rafRef.current = requestAnimationFrame(syncPreviewFrame);
    };

    const onTimeUpdate = () => {
      const t = video.currentTime;
      if (previewRangeEnd !== null && t >= previewRangeEnd) {
        video.currentTime = previewRangeEnd;
        publishCurrentTime(previewRangeEnd, true);
        clearPreviewRange();
        video.pause();
        return;
      }
      const audioLayer = getPreviewAudioLayer(t, editOperations, previewCuts);
      video.muted = audioLayer === 'mute' || audioLayer === 'room-tone';
      setRoomToneActive(audioLayer === 'room-tone' && !video.paused && !video.ended);
      publishCurrentTime(t);
    };

    const onPlay = () => {
      setIsPlaying(true);
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(syncPreviewFrame);
    };
    const onPause = () => {
      setIsPlaying(false);
      video.muted = false;
      setRoomToneActive(false);
      cancelAnimationFrame(rafRef.current);
    };
    const onEnded = () => {
      clearPreviewRange();
      publishCurrentTime(video.currentTime, true);
    };
    const onLoadedMetadata = () => setDuration(video.duration);

    video.addEventListener('ended', onEnded);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('loadedmetadata', onLoadedMetadata);
    if (!video.paused && !video.ended) rafRef.current = requestAnimationFrame(syncPreviewFrame);

    return () => {
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.muted = false;
      setRoomToneActive(false);
      cancelAnimationFrame(rafRef.current);
    };
  }, [videoRef, clock, editOperations, previewCuts, previewRangeEnd, clearPreviewRange, publishCurrentTime, setIsPlaying, setDuration, setRoomToneActive]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !seekRequest || duration <= 0) return;
    if (seekRequest === lastSeekRequestRef.current) return;
    lastSeekRequestRef.current = seekRequest;

    const nextTime = clock.seek(seekRequest.time, seekRequest.direction);
    if (seekRequest.play && previewRangeEnd !== null && nextTime >= previewRangeEnd) {
      video.pause();
      clearPreviewRange();
      return;
    }
    video.currentTime = nextTime;
    publishCurrentTime(nextTime, true);

    if (seekRequest.play) {
      play(video);
    }
  }, [videoRef, seekRequest, duration, clock, play, previewRangeEnd, clearPreviewRange, publishCurrentTime]);

  useEffect(() => {
    return () => {
      if (!noiseRef.current) return;
      noiseRef.current.source.stop();
      void noiseRef.current.context.close();
      noiseRef.current = null;
    };
  }, []);

  return { seekTo, togglePlay, clock };
}
