import { useState, useCallback, useRef } from 'react';

export default function useMicrophoneRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [permissionsGranted, setPermissionsGranted] = useState(true);
  const [audioData, setAudioData] = useState(new Uint8Array(0));
  const audioContextRef = useRef(null);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, sampleRate: 44100 } 
      });
      setPermissionsGranted(true);
      setIsRecording(true);
      
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      
      analyser.fftSize = 2048;
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      
      // Biquad Filter for Pre-processing
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 100; // Trim rumble/mechanical noise
      
      source.connect(filter);
      filter.connect(analyser);

      const updateData = () => {
        if (!isRecording) return;
        analyser.getByteTimeDomainData(dataArray);
        setAudioData(new Uint8Array(dataArray));
        requestAnimationFrame(updateData);
      };
      updateData();
    } catch (err) {
      setPermissionsGranted(false);
      console.error('Microphone access denied', err);
    }
  }, [isRecording]);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
  }, []);

  return { isRecording, startRecording, stopRecording, audioData, permissionsGranted };
}
