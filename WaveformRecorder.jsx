import React, { useRef, useEffect } from 'react';

export default function WaveformRecorder({ data, isRecording }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !isRecording) return;
    const ctx = canvas.getContext('2d');
    
    let animationId;
    const renderWaveform = () => {
      // Direct rendering of waveform from ByteTimeDomainData via canvas for 60 FPS performance
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      
      ctx.beginPath();
      const sliceWidth = canvas.width * 1.0 / (data?.length || 1);
      let x = 0;
      
      if (data) {
        for (let i = 0; i < data.length; i++) {
          const v = data[i] / 128.0;
          const y = v * canvas.height / 2;
          
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
          x += sliceWidth;
        }
      }
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();

      animationId = requestAnimationFrame(renderWaveform);
    };

    renderWaveform();
    return () => cancelAnimationFrame(animationId);
  }, [data, isRecording]);

  return <canvas ref={canvasRef} width={600} height={200} className="waveform-canvas" />;
}
