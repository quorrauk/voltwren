import { useEffect, useRef } from 'preact/hooks';

/** Plays the buzzer's note quietly, as a square wave like the real thing. */
export function useSound(hz: number) {
  const ref = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);
  useEffect(() => {
    if (hz && !ref.current) {
      const ctx = new AudioContext(), osc = new OscillatorNode(ctx, { type: 'square' }), gain = new GainNode(ctx, { gain: 0 });
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      ref.current = { ctx, osc, gain };
    }
    const s = ref.current;
    if (!s) return;
    if (hz) s.osc.frequency.value = Math.min(hz, 12_000);
    s.gain.gain.setTargetAtTime(hz ? 0.04 : 0, s.ctx.currentTime, 0.005);
  }, [hz]);
  useEffect(() => () => void ref.current?.ctx.close(), []);
}
