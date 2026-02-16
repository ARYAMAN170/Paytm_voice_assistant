import { useRef, useEffect } from "react";

interface WaveformProps {
  stream: MediaStream | null;
}

const Waveform = ({ stream }: WaveformProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const bars = 40;
  // Refs for the bar elements to update them directly
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!stream) {
      // Reset bars if no stream
      barRefs.current.forEach(bar => {
        if(bar) bar.style.height = "10%";
      });
      return;
    }

    const initAudio = () => {
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioContextRef.current = audioCtx;
        
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256; // Smaller fftSize for fewer, chunkier bars (128 bin count)
        analyserRef.current = analyser;

        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);
        sourceRef.current = source;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const draw = () => {
          if (!analyserRef.current) return;

          analyserRef.current.getByteFrequencyData(dataArray);

          // We have significantly more data points (bufferLength ~ 128) than bars (40)
          // So we need to sample or average the data to fit the bars.
          const step = Math.floor(bufferLength / bars);

          barRefs.current.forEach((bar, index) => {
            if (bar) {
              const dataIndex = index * step;
              const value = dataArray[dataIndex];
              
              // Scale value (0-255) to percentage (10% - 100%)
              const percent = Math.max(10, (value / 255) * 100);
              
              bar.style.height = `${percent}%`;
              bar.style.opacity = `${Math.max(0.3, value / 255)}`;
            }
          });

          animationRef.current = requestAnimationFrame(draw);
        };

        draw();
      } catch (err) {
        console.error("Error initializing audio context:", err);
      }
    };

    initAudio();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [stream]);

  return (
    <div 
      ref={containerRef}
      className="flex items-center justify-center gap-[3px] h-[100px]"
    >
      {[...Array(bars)].map((_, i) => (
        <div
          key={i}
          ref={(el) => { barRefs.current[i] = el; }}
          className="w-[4px] rounded-full bg-paytm-cyan transition-[height] duration-75 ease-linear will-change-[height,opacity]"
          style={{
            height: "10%",
            opacity: 0.3,
          }}
        />
      ))}
    </div>
  );
};

export default Waveform;
