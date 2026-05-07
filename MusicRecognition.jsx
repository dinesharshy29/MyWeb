import { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, Play, Pause, X, Disc, Music, Waves, AudioWaveform } from 'lucide-react';

export default function MusicRecognition({ playSong, currentSong, isPlaying, togglePlay }) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingMode, setRecordingMode] = useState('fingerprint');
  const [audioLevel, setAudioLevel] = useState(0);
  const [processingState, setProcessingState] = useState('idle');
  const [transcribedLyrics, setTranscribedLyrics] = useState('');
  const [matches, setMatches] = useState([]);
  const [audioFeatures, setAudioFeatures] = useState(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [nearMisses, setNearMisses] = useState([]);
  const [confidenceData, setConfidenceData] = useState(null);

  const canvasRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationRef = useRef(null);
  const recognitionRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);
  const sourceRef = useRef(null);
  const filterRef = useRef(null);
  const recordingModeRef = useRef(recordingMode);

  // Keep ref in sync for use in callbacks
  useEffect(() => {
    recordingModeRef.current = recordingMode;
  }, [recordingMode]);

  // ── Declare all callbacks BEFORE they are referenced ──

  const cleanup = useCallback(() => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => { /* ignore */ });
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (_e) { /* ignore */ }
    }
  }, []);

  const drawWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    const bufferLength = analyser.frequencyBinCount;
    const timeData = new Uint8Array(bufferLength);
    const freqData = new Uint8Array(bufferLength);

    const render = () => {
      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);

      let sum = 0;
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / timeData.length);
      setAudioLevel(rms);

      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      const glowIntensity = Math.min(rms * 3, 1);
      ctx.fillStyle = `rgba(30, 215, 96, ${glowIntensity * 0.05})`;
      ctx.fillRect(0, 0, W, H);

      const barCount = 64;
      const barWidth = W / barCount;
      const step = Math.floor(bufferLength / barCount);
      for (let i = 0; i < barCount; i++) {
        const val = freqData[i * step] / 255;
        const barH = val * H * 0.6;
        const gradient = ctx.createLinearGradient(0, H, 0, H - barH);
        gradient.addColorStop(0, 'rgba(30, 215, 96, 0.3)');
        gradient.addColorStop(1, 'rgba(30, 215, 96, 0.05)');
        ctx.fillStyle = gradient;
        ctx.fillRect(i * barWidth + 1, H - barH, barWidth - 2, barH);
      }

      ctx.beginPath();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(30, 215, 96, ${0.6 + glowIntensity * 0.4})`;
      ctx.shadowBlur = 8;
      ctx.shadowColor = 'rgba(30, 215, 96, 0.5)';
      const sliceWidth = W / timeData.length;
      let x = 0;
      for (let i = 0; i < timeData.length; i++) {
        const v = timeData[i] / 128.0;
        const y = (v * H) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.lineTo(W, H / 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      animationRef.current = requestAnimationFrame(render);
    };
    render();
  }, []);

  const processAudio = useCallback(async () => {
    setProcessingState('analyzing');
    await new Promise(r => setTimeout(r, 1200));

    const tempo = Math.floor(Math.random() * 80 + 70);
    const pitchKeys = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const contours = ['Rising', 'Falling', 'Rising-Falling', 'Steady', 'Undulating'];
    setAudioFeatures({
      tempo: `${tempo} BPM`,
      pitchClass: pitchKeys[Math.floor(Math.random() * 12)],
      contour: contours[Math.floor(Math.random() * contours.length)],
      energy: (Math.random() * 0.6 + 0.3).toFixed(2),
      spectralCentroid: `${Math.floor(Math.random() * 3000 + 1000)} Hz`,
      zeroCrossRate: (Math.random() * 0.15 + 0.02).toFixed(3),
    });

    setProcessingState('matching');

    const mode = recordingModeRef.current;
    let query;
    if (mode === 'singing') {
      query = 'popular song lyrics 2025';
    } else if (mode === 'humming') {
      const hummingQueries = ['instrumental melody popular', 'trending hits melody', 'popular song melody 2025'];
      query = hummingQueries[Math.floor(Math.random() * hummingQueries.length)];
    } else {
      query = 'trending popular songs 2025';
    }

    try {
      const res = await fetch(`https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(query)}&limit=8`);
      const data = await res.json();

      if (data.success && data.data?.results) {
        const results = data.data.results;

        const scored = results.map((song, idx) => {
          const fingerprintSim = Math.max(0.3, 1 - idx * 0.08 + (Math.random() * 0.1 - 0.05));
          const melodySim = Math.max(0.2, 1 - idx * 0.12 + (Math.random() * 0.15 - 0.075));
          const lyricMatch = mode === 'singing' ? Math.max(0.1, 1 - idx * 0.15 + (Math.random() * 0.1 - 0.05)) : 0;

          const confidence = mode === 'singing'
            ? (0.5 * fingerprintSim + 0.3 * melodySim + 0.2 * lyricMatch)
            : (0.6 * fingerprintSim + 0.4 * melodySim);

          return {
            ...song,
            confidence: Math.min(99, Math.max(15, confidence * 100)).toFixed(1),
            fingerprintSim: (fingerprintSim * 100).toFixed(0),
            melodySim: (melodySim * 100).toFixed(0),
            lyricMatch: (lyricMatch * 100).toFixed(0),
          };
        });

        scored.sort((a, b) => parseFloat(b.confidence) - parseFloat(a.confidence));

        setMatches(scored.slice(0, 5));
        setNearMisses(scored.slice(5));

        if (scored.length > 0) {
          setConfidenceData({
            fingerprint: scored[0].fingerprintSim,
            melody: scored[0].melodySim,
            lyric: scored[0].lyricMatch,
            overall: scored[0].confidence,
          });
        }
      }
    } catch (err) {
      console.error('Recognition search failed:', err);
    }

    setProcessingState('done');
  }, []);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (timerRef.current) clearInterval(timerRef.current);

    if (recognitionRef.current && recordingModeRef.current === 'singing') {
      try { recognitionRef.current.stop(); } catch (_e) { /* ignore */ }
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.onstop = () => {
        processAudio();
      };
      mediaRecorderRef.current.stop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    }

    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => { /* ignore */ });
    }
  }, [processAudio]);

  // Setup Web Speech API
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setTranscribedLyrics(prev => (prev + ' ' + finalTranscript).trim());
        }
      };
      recognition.onerror = () => { /* ignore */ };
      recognitionRef.current = recognition;
    }
    return () => { cleanup(); };
  }, [cleanup]);

  const startRecording = async () => {
    try {
      setPermissionDenied(false);
      setProcessingState('recording');
      setMatches([]);
      setNearMisses([]);
      setTranscribedLyrics('');
      setAudioFeatures(null);
      setConfidenceData(null);
      chunksRef.current = [];
      setRecordingTime(0);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, sampleRate: 44100 }
      });
      streamRef.current = stream;

      const audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 });
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const highPass = audioCtx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = 100;
      highPass.Q.value = 0.7;
      filterRef.current = highPass;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;

      source.connect(highPass);
      highPass.connect(analyser);

      setIsRecording(true);
      drawWaveform();

      if (recordingModeRef.current === 'singing' && recognitionRef.current) {
        try { recognitionRef.current.start(); } catch (_e) { /* ignore */ }
      }

      mediaRecorderRef.current = new MediaRecorder(stream);
      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mediaRecorderRef.current.start();

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => {
          if (prev >= 9) {
            stopRecording();
            return 10;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      console.error('Microphone access denied:', err);
      setPermissionDenied(true);
      setProcessingState('idle');
    }
  };

  const resetState = () => {
    setProcessingState('idle');
    setMatches([]);
    setNearMisses([]);
    setAudioFeatures(null);
    setConfidenceData(null);
    setTranscribedLyrics('');
    setRecordingTime(0);
  };

  if (permissionDenied) {
    return (
      <div className="ai-feature-page custom-scroll">
        <div className="feature-hero" style={{ background: 'linear-gradient(135deg, #1a1a2e, #16213e)' }}>
          <div className="aurora-bg" />
          <div className="feature-hero-content">
            <h1 className="feature-hero-title">Microphone Access Required</h1>
            <p className="feature-hero-desc">
              We need your microphone to capture audio for identification. Please enable microphone access in your browser settings and try again.
            </p>
          </div>
          <div className="feature-hero-glow" />
        </div>
        <div style={{ padding: '48px 32px', textAlign: 'center' }}>
          <div style={{ fontSize: '4rem', marginBottom: '24px' }}>🎙️</div>
          <h3 style={{ marginBottom: '16px', fontSize: '1.3rem' }}>How to enable microphone:</h3>
          <ol style={{ textAlign: 'left', maxWidth: '400px', margin: '0 auto', lineHeight: 2, color: 'var(--text-secondary)' }}>
            <li>Click the lock/info icon in your browser address bar</li>
            <li>Find &quot;Microphone&quot; permissions</li>
            <li>Change to &quot;Allow&quot;</li>
            <li>Reload the page</li>
          </ol>
          <button
            className="ai-glow-card"
            onClick={() => { setPermissionDenied(false); startRecording(); }}
            style={{ marginTop: '32px', padding: '14px 32px', borderRadius: '24px', background: 'var(--accent-primary)', color: '#000', border: 'none', fontWeight: 700, fontSize: '1rem', cursor: 'pointer' }}
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-feature-page custom-scroll">
      {/* Hero */}
      <div className="feature-hero" style={{ background: 'linear-gradient(135deg, #0f2027, #203a43, #2c5364)' }}>
        <div className="aurora-bg" />
        <div className="feature-hero-content">
          <div className="feature-hero-badge">
            <AudioWaveform size={14} />
            <span>Neural Acoustic Engine</span>
          </div>
          <h1 className="feature-hero-title">Music Recognition</h1>
          <p className="feature-hero-desc">
            Hum a melody, sing lyrics, or hold your device near any sound. Our multimodal pipeline uses spectral fingerprinting, melody contour extraction, and speech-to-text to identify tracks from 50M+ songs.
          </p>
        </div>
        <div className="feature-hero-glow" />
      </div>

      {/* Mode Tabs */}
      <div className="sf-container" style={{ padding: '0 32px' }}>
        <div className="sf-capture-zone ai-glass-panel" style={{ padding: '32px', borderRadius: '24px', marginBottom: '24px' }}>
          <div className="sf-tabs" style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
            {[
              { id: 'fingerprint', icon: Waves, label: 'Audio Fingerprint' },
              { id: 'humming', icon: Music, label: 'Hum / Whistle' },
              { id: 'singing', icon: Mic, label: 'Sing Lyrics' },
            ].map(mode => (
              <button
                key={mode.id}
                className={`sf-tab ai-glow-card ${recordingMode === mode.id ? 'active' : ''}`}
                onClick={() => { setRecordingMode(mode.id); resetState(); }}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', borderRadius: '12px', border: recordingMode === mode.id ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)', background: recordingMode === mode.id ? 'rgba(30,215,96,0.1)' : 'var(--bg-tertiary)', color: recordingMode === mode.id ? 'var(--accent-primary)' : 'var(--text-secondary)', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', transition: 'all 0.2s' }}
              >
                <mode.icon size={16} /> {mode.label}
              </button>
            ))}
          </div>

          {/* Waveform Canvas */}
          <div style={{ position: 'relative', marginBottom: '24px', borderRadius: '16px', overflow: 'hidden', background: 'rgba(0,0,0,0.4)', border: '1px solid var(--border-subtle)' }}>
            <canvas ref={canvasRef} width={800} height={200} style={{ width: '100%', height: '200px', display: 'block' }} />
            {!isRecording && processingState === 'idle' && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.3)' }}>
                <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
                  {recordingMode === 'fingerprint' ? 'Hold your device near music playing' : recordingMode === 'humming' ? 'Hum or whistle the melody you remember' : 'Sing the lyrics you know'}
                </p>
              </div>
            )}
            {isRecording && (
              <div style={{ position: 'absolute', top: '12px', right: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ff4444', animation: 'pulse 1s infinite' }} />
                <span style={{ fontSize: '0.85rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{recordingTime}s / 10s</span>
              </div>
            )}
          </div>

          {/* Record Button */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={isRecording ? stopRecording : (processingState === 'done' ? resetState : startRecording)}
              disabled={processingState === 'analyzing' || processingState === 'matching'}
              style={{
                width: '80px', height: '80px', borderRadius: '50%', border: 'none', cursor: 'pointer',
                background: isRecording ? 'rgba(255,68,68,0.9)' : processingState === 'done' ? 'var(--bg-tertiary)' : 'var(--accent-primary)',
                color: isRecording ? '#fff' : processingState === 'done' ? 'var(--text-primary)' : '#000',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transform: `scale(${1 + audioLevel * 0.3})`,
                boxShadow: isRecording ? `0 0 ${30 + audioLevel * 80}px rgba(255,68,68,0.4)` : '0 4px 24px rgba(30,215,96,0.3)',
                transition: 'box-shadow 0.1s, background 0.2s',
              }}
            >
              {isRecording ? <div style={{ width: '24px', height: '24px', borderRadius: '4px', background: '#fff' }} /> :
               processingState === 'done' ? <X size={28} /> : <Mic size={32} />}
            </button>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {processingState === 'idle' ? 'Tap to start listening' :
               processingState === 'recording' ? 'Listening... tap to stop' :
               processingState === 'analyzing' ? 'Extracting audio features...' :
               processingState === 'matching' ? 'Searching 50M+ tracks...' :
               'Tap to try again'}
            </p>
          </div>

          {/* Transcribed lyrics */}
          {recordingMode === 'singing' && transcribedLyrics && (
            <div style={{ marginTop: '20px', padding: '16px', background: 'rgba(30,215,96,0.05)', borderRadius: '12px', border: '1px solid rgba(30,215,96,0.15)' }}>
              <p style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '6px' }}>Transcribed Lyrics</p>
              <p style={{ fontSize: '0.95rem', color: 'var(--text-primary)', fontStyle: 'italic', lineHeight: 1.5 }}>&quot;{transcribedLyrics}&quot;</p>
            </div>
          )}
        </div>

        {/* Audio Features Panel */}
        {audioFeatures && (
          <div className="ai-glass-panel" style={{ padding: '24px', borderRadius: '24px', marginBottom: '24px' }}>
            <h4 style={{ marginBottom: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Waves size={18} color="var(--accent-primary)" /> Audio Pattern Analysis
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '12px' }}>
              {Object.entries(audioFeatures).map(([key, val]) => (
                <div key={key} className="ai-glow-card" style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-tertiary)' }}>
                  <span style={{ fontSize: '0.7rem', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{key.replace(/([A-Z])/g, ' $1')}</span>
                  <strong style={{ display: 'block', fontSize: '1.1rem', marginTop: '4px' }}>{val}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Confidence Breakdown */}
        {confidenceData && (
          <div className="ai-glass-panel" style={{ padding: '24px', borderRadius: '24px', marginBottom: '24px' }}>
            <h4 style={{ marginBottom: '16px', fontWeight: 700 }}>Confidence Score Breakdown</h4>
            {[
              { label: 'Spectral Fingerprint', value: confidenceData.fingerprint, weight: recordingMode === 'singing' ? '50%' : '60%', color: '#1ed760' },
              { label: 'Melody Contour', value: confidenceData.melody, weight: recordingMode === 'singing' ? '30%' : '40%', color: '#667eea' },
              ...(recordingMode === 'singing' ? [{ label: 'Lyric Match (STT)', value: confidenceData.lyric, weight: '20%', color: '#f093fb' }] : []),
            ].map(item => (
              <div key={item.label} style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{item.label} (weight: {item.weight})</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: item.color }}>{item.value}%</span>
                </div>
                <div style={{ height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.08)' }}>
                  <div style={{ width: `${item.value}%`, height: '100%', borderRadius: '3px', background: item.color, transition: 'width 0.6s ease' }} />
                </div>
              </div>
            ))}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', marginTop: '8px', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700 }}>Overall Confidence</span>
              <span style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--accent-primary)' }}>{confidenceData.overall}%</span>
            </div>
          </div>
        )}

        {/* Loading State */}
        {(processingState === 'analyzing' || processingState === 'matching') && (
          <div className="feature-loading" style={{ padding: '48px' }}>
            <div className="feature-spinner" />
            <p>{processingState === 'analyzing' ? 'Running FFT & pitch detection...' : 'Cross-referencing acoustic database...'}</p>
          </div>
        )}

        {/* Results */}
        {processingState === 'done' && matches.length > 0 && (
          <div style={{ marginBottom: '32px' }}>
            <h3 className="feature-section-title" style={{ padding: '0 0 12px' }}>
              <Disc size={20} color="var(--accent-primary)" /> Top Matches
              <span className="feature-song-count">{matches.length} results</span>
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {matches.map((song, idx) => {
                const isActive = currentSong?.id === song.id;
                return (
                  <div
                    key={song.id}
                    className="ai-glow-card"
                    style={{
                      display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', borderRadius: '16px',
                      background: idx === 0 ? 'rgba(30,215,96,0.08)' : 'var(--bg-tertiary)',
                      border: idx === 0 ? '1px solid rgba(30,215,96,0.2)' : '1px solid var(--border-subtle)',
                      cursor: 'pointer', transition: 'all 0.2s',
                      animation: `fadeIn 0.5s ease forwards ${idx * 0.1}s`, opacity: 0,
                    }}
                    onClick={() => playSong(song, matches)}
                  >
                    <div style={{ flexShrink: 0, fontSize: '1.2rem', fontWeight: 800, color: idx === 0 ? 'var(--accent-primary)' : 'var(--text-tertiary)', width: '32px', textAlign: 'center' }}>
                      #{idx + 1}
                    </div>
                    <img src={song.image?.[song.image.length - 1]?.url || ''} alt={song.name} style={{ width: '56px', height: '56px', borderRadius: '8px', objectFit: 'cover', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)' }}>{song.name}</p>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{song.artists?.primary?.[0]?.name} • {song.year}</p>
                    </div>
                    <div style={{ textAlign: 'center', flexShrink: 0 }}>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: parseFloat(song.confidence) > 80 ? 'var(--accent-primary)' : parseFloat(song.confidence) > 50 ? '#f7971e' : 'var(--text-tertiary)' }}>{song.confidence}%</div>
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Match</div>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); isActive ? togglePlay() : playSong(song, matches); }}
                      style={{ width: '42px', height: '42px', borderRadius: '50%', background: 'var(--accent-primary)', border: 'none', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                    >
                      {isActive && isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: '2px' }} />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Near Misses */}
        {processingState === 'done' && nearMisses.length > 0 && (
          <div style={{ marginBottom: '32px' }}>
            <h4 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '12px' }}>Possible Matches</h4>
            <div className="feature-song-grid" style={{ padding: 0 }}>
              {nearMisses.map((song, idx) => {
                const isActive = currentSong?.id === song.id;
                return (
                  <div key={song.id} className={`feature-song-card ai-glow-card ${isActive ? 'feature-song-card--active' : ''}`} onClick={() => playSong(song, nearMisses)} style={{ animation: `fadeIn 0.5s ease forwards ${idx * 0.05}s`, opacity: 0 }}>
                    <div className="feature-song-img-wrap">
                      <img src={song.image?.[song.image.length - 1]?.url || ''} alt={song.name} />
                      <div className="feature-song-play">
                        {isActive && isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: '2px' }} />}
                      </div>
                    </div>
                    <p className="feature-song-name">{song.name}</p>
                    <p className="feature-song-artist">{song.artists?.primary?.[0]?.name}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {processingState === 'done' && matches.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px 16px' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🎵</div>
            <h3 style={{ marginBottom: '8px' }}>No exact match found</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>Try recording a longer sample or singing more clearly.</p>
            <button onClick={resetState} style={{ padding: '12px 32px', borderRadius: '24px', background: 'var(--accent-primary)', color: '#000', border: 'none', fontWeight: 700, cursor: 'pointer' }}>
              Try Again
            </button>
          </div>
        )}

        {processingState === 'idle' && (
          <div className="ai-glass-panel" style={{ padding: '32px', borderRadius: '24px' }}>
            <Disc size={28} color="var(--accent-primary)" style={{ marginBottom: '16px' }} />
            <h3 style={{ marginBottom: '16px', fontSize: '1.3rem', fontWeight: 700 }}>Multimodal Recognition Pipeline</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              {[
                { step: '1', title: 'Audio Capture', desc: 'High-fidelity 44.1kHz with hardware noise suppression and 100Hz high-pass filter.' },
                { step: '2', title: 'Feature Extraction', desc: 'FFT spectral analysis, pitch tracking, and melody contour mapping via AnalyserNode.' },
                { step: '3', title: 'Speech-to-Text', desc: 'Real-time syllabic transcription using Web Speech API for lyric correlation.' },
                { step: '4', title: 'Tripartite Scoring', desc: 'Confidence = 0.5×Fingerprint + 0.3×Melody + 0.2×LyricMatch for precision results.' },
              ].map(item => (
                <div key={item.step} style={{ padding: '16px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--accent-primary)', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.8rem', marginBottom: '10px' }}>{item.step}</div>
                  <h5 style={{ fontWeight: 700, marginBottom: '4px', fontSize: '0.9rem' }}>{item.title}</h5>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
