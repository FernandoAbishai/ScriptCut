import { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';

export type WaveformData = { peaks: number[]; audioError: string | null };

// One bounded extraction per source for the timeline and voice-only preview.
export function useWaveformData(): WaveformData {
  const [audioError, setAudioError] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const videoUrl = useEditorStore((s) => s.videoUrl);
  const videoPath = useEditorStore((s) => s.videoPath);
  const duration = useEditorStore((s) => s.duration);

  useEffect(() => {
    setAudioError(null);
    setPeaks([]);
    if (!videoUrl || !videoPath || !Number.isFinite(duration) || duration <= 0) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const url = new URL(videoUrl);
        url.pathname = '/audio/waveform';
        url.searchParams.set('duration', String(duration));
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('No decodable audio track');
        const data = await response.json();
        if (!Array.isArray(data.peaks) || data.peaks.length === 0) throw new Error('No waveform data');
        if (!controller.signal.aborted) setPeaks(data.peaks);
      } catch {
        if (!controller.signal.aborted) setAudioError('Waveform unavailable');
      }
    };
    void load();
    return () => controller.abort();
  }, [duration, videoPath, videoUrl]);

  return { peaks, audioError };
}
