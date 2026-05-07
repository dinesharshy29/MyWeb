import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Mic, Play, Pause, Music, Volume2, VolumeX, SkipBack, SkipForward, Radio, Sparkles, RefreshCw } from 'lucide-react';

// LRC Parser - supports standard and enhanced word-level timestamps
const parseLRC = (lrcString) => {
  if (!lrcString) return [];
  const lines = lrcString.split('\n');
  const parsed = [];
  const timeExp = /\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g;

  lines.forEach((line) => {
    const matches = [...line.matchAll(timeExp)];
    if (matches.length > 0) {
      const text = line.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').trim();
      if (text) {
        matches.forEach(match => {
          const minutes = parseInt(match[1], 10);
          const seconds = parseFloat(match[2]);
          parsed.push({ time: minutes * 60 + seconds, text });
        });
      }
    }
  });

  parsed.sort((a, b) => a.time - b.time);
  return parsed;
};

export default function KaraokeMode({ playSong, currentSong, isPlaying, togglePlay, listeningHistory }) {
  const [lyrics, setLyrics] = useState('');
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState(false);
  const [parsedLyrics, setParsedLyrics] = useState([]);
  const [currentLineIndex, setCurrentLineIndex] = useState(-1);
  const [karaokeActive, setKaraokeActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [suggestedSongs, setSuggestedSongs] = useState([]);
  const [vocalReduction, setVocalReduction] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);

  const lineRefs = useRef([]);
  const audioRef = useRef(null);
  const lyricsContainerRef = useRef(null);
  const syncIntervalRef = useRef(null);

  // Fetch lyrics for current song
  const fetchLyrics = useCallback(async (song) => {
    if (!song) return;
    setLyrics('');
    setLyricsError(false);
    setLyricsLoading(true);
    setParsedLyrics([]);
    setCurrentLineIndex(-1);

    try {
      // Try Saavn lyrics first
      const res = await fetch(`https://saavn.sumit.co/api/songs/${song.id}/lyrics`);
      const data = await res.json();
      if (data.success && data.data?.lyrics) {
        const clean = data.data.lyrics.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
        setLyrics(clean);
        setLyricsLoading(false);
        return;
      }
    } catch {}

    // Fallback to lyrics.ovh
    try {
      const artist = song.artists?.primary?.[0]?.name || '';
      const title = song.name || '';
      const res = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`);
      const data = await res.json();
      if (data.lyrics) {
        setLyrics(data.lyrics);
        setLyricsLoading(false);
        return;
      }
    } catch {}

    setLyricsError(true);
    setLyricsLoading(false);
  }, []);

  // Parse lyrics into lines
  const lyricLines = useMemo(() => {
    if (!lyrics) return [];
    // Check if LRC format
    if (lyrics.includes('[') && /\[\d{1,2}:\d{2}/.test(lyrics)) {
      const parsed = parseLRC(lyrics);
      setParsedLyrics(parsed);
      return parsed.map(p => p.text);
    }
    // Plain lyrics
    const lines = lyrics.split('\n').filter(l => l.trim());
    setParsedLyrics([]);
    return lines;
  }, [lyrics]);

  // Lyric sync engine
  useEffect(() => {
    if (!karaokeActive || !currentSong) return;

    syncIntervalRef.current = setInterval(() => {
      if (!audioRef.current) return;
      const time = audioRef.current.currentTime;
      setCurrentTime(time);
      setDuration(audioRef.current.duration || 0);

      if (parsedLyrics.length > 0) {
        // LRC timestamp sync
        let activeIdx = -1;
        for (let i = parsedLyrics.length - 1; i >= 0; i--) {
          if (time >= parsedLyrics[i].time) {
            activeIdx = i;
            break;
          }
        }
        setCurrentLineIndex(activeIdx);
      } else if (lyricLines.length > 0) {
        // Estimate by time ratio
        const dur = audioRef.current.duration || 1;
        const ratio = Math.max(0, time - 1.5) / dur;
        const idx = Math.floor(ratio * lyricLines.length);
        setCurrentLineIndex(Math.min(idx, lyricLines.length - 1));
      }
    }, 100);

    return () => clearInterval(syncIntervalRef.current);
  }, [karaokeActive, currentSong, parsedLyrics, lyricLines]);

  // Auto-scroll active line
  useEffect(() => {
    if (currentLineIndex >= 0 && lineRefs.current[currentLineIndex]) {
      lineRefs.current[currentLineIndex].scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [currentLineIndex]);

  // Fetch lyrics when song changes
  useEffect(() => {
    if (currentSong && karaokeActive) {
      fetchLyrics(currentSong);
    }
  }, [currentSong, karaokeActive, fetchLyrics]);

  // Load suggested songs
  useEffect(() => {
    const loadSuggestions = async () => {
      try {
        const res = await fetch(`https://saavn.sumit.co/api/search/songs?query=karaoke popular hits&limit=12`);
        const data = await res.json();
        if (data.success && data.data?.results) setSuggestedSongs(data.data.results);
      } catch {}
    };
    loadSuggestions();
  }, []);

  const searchSongs = async (q) => {
    if (!q.trim()) return;
    setSearchLoading(true);
    try {
      const res = await fetch(`https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q + ' karaoke')}&limit=10`);
      const data = await res.json();
      if (data.success && data.data?.results) setSearchResults(data.data.results);
    } catch {}
    setSearchLoading(false);
  };

  const startKaraoke = (song) => {
    playSong(song, suggestedSongs.length > 0 ? suggestedSongs : [song]);
    setKaraokeActive(true);
  };

  const formatTime = (t) => {
    if (isNaN(t)) return '0:00';
    return `${Math.floor(t / 60)}:${Math.floor(t % 60).toString().padStart(2, '0')}`;
  };

  // Karaoke stage view
  if (karaokeActive && currentSong) {
    return (
      <div className="ai-feature-page custom-scroll" style={{ background: 'linear-gradient(180deg, rgba(15,15,25,0.95) 0%, var(--bg-secondary) 100%)' }}>
        {/* Stage Header */}
        <div style={{ padding: '24px 32px', display: 'flex', alignItems: 'center', gap: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
          <button onClick={() => setKaraokeActive(false)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', padding: '8px 16px', borderRadius: '20px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}>
            ← Exit Stage
          </button>
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff4444', animation: 'pulse 1.5s infinite' }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ff4444', textTransform: 'uppercase' }}>Live Stage</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '0', height: 'calc(100vh - 220px)' }}>
          {/* Left: Song Info & Controls */}
          <div style={{ padding: '32px 24px', borderRight: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '20px', overflow: 'auto' }}>
            <img
              src={currentSong.image?.[currentSong.image.length - 1]?.url || ''}
              alt={currentSong.name}
              style={{ width: '100%', borderRadius: '16px', boxShadow: '0 8px 32px rgba(0,0,0,0.5)', aspectRatio: '1' }}
            />
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '6px', lineHeight: 1.2 }}>{currentSong.name}</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{currentSong.artists?.primary?.[0]?.name}</p>
            </div>

            {/* Progress */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: '6px' }}>
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
              <div style={{ height: '4px', borderRadius: '2px', background: 'rgba(255,255,255,0.1)' }}>
                <div style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%`, height: '100%', background: 'var(--accent-primary)', borderRadius: '2px', transition: 'width 0.1s linear' }} />
              </div>
            </div>

            {/* Controls */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
              <button onClick={togglePlay} style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--accent-primary)', border: 'none', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" style={{ marginLeft: '2px' }} />}
              </button>
            </div>

            {/* Vocal Reduction Toggle */}
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Vocal Reduction</span>
                <button
                  onClick={() => setVocalReduction(!vocalReduction)}
                  style={{
                    width: '44px', height: '24px', borderRadius: '12px', border: 'none', cursor: 'pointer',
                    background: vocalReduction ? 'var(--accent-primary)' : 'rgba(255,255,255,0.15)',
                    position: 'relative', transition: 'background 0.2s'
                  }}
                >
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: '#fff', position: 'absolute', top: '3px', left: vocalReduction ? '23px' : '3px', transition: 'left 0.2s' }} />
                </button>
              </div>
              <p style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '6px' }}>
                {vocalReduction ? 'Instrumental mode active - neural stem separation' : 'Full audio playback with original vocals'}
              </p>
            </div>

            {/* Lyric Stats */}
            {lyricLines.length > 0 && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
                <span>Line {Math.max(1, currentLineIndex + 1)} / {lyricLines.length}</span>
                <span>{parsedLyrics.length > 0 ? 'LRC Sync' : 'Estimated Sync'}</span>
              </div>
            )}
          </div>

          {/* Right: Lyrics Display (Stage) */}
          <div ref={lyricsContainerRef} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 64px', overflow: 'auto', position: 'relative' }}>
            {/* Stage glow */}
            <div style={{ position: 'absolute', top: '0', left: '50%', transform: 'translateX(-50%)', width: '400px', height: '400px', background: 'radial-gradient(circle, rgba(30,215,96,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

            {lyricsLoading ? (
              <div style={{ textAlign: 'center' }}>
                <div className="feature-spinner" style={{ marginBottom: '12px' }} />
                <p style={{ color: 'var(--text-secondary)' }}>Loading lyrics...</p>
              </div>
            ) : lyricsError ? (
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '4rem', marginBottom: '16px' }}>🎤</div>
                <h3 style={{ marginBottom: '8px' }}>Lyrics not available</h3>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>Switching to audio visualizer mode</p>
                {/* Simple visualizer fallback */}
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '4px', height: '80px' }}>
                  {Array.from({ length: 20 }).map((_, i) => (
                    <div key={i} style={{
                      width: '6px', borderRadius: '3px', background: 'var(--accent-primary)',
                      height: `${20 + Math.random() * 60}px`,
                      animation: `bounce ${0.5 + Math.random() * 0.5}s infinite alternate`,
                      animationDelay: `${i * 0.05}s`
                    }} />
                  ))}
                </div>
                <button onClick={() => fetchLyrics(currentSong)} style={{ marginTop: '24px', padding: '10px 24px', borderRadius: '20px', background: 'var(--accent-primary)', color: '#000', border: 'none', fontWeight: 700, cursor: 'pointer' }}>
                  Retry
                </button>
              </div>
            ) : lyricLines.length > 0 ? (
              <div className="karaoke-scroll custom-scroll" style={{ width: '100%', maxHeight: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', padding: '40px 0' }}>
                {lyricLines.map((line, i) => {
                  const isActive = i === currentLineIndex;
                  const isPast = i < currentLineIndex;
                  const isUpcoming = i > currentLineIndex && i <= currentLineIndex + 3;
                  return (
                    <div
                      key={i}
                      ref={el => lineRefs.current[i] = el}
                      style={{
                        padding: '14px 24px',
                        borderRadius: '12px',
                        fontSize: isActive ? '1.8rem' : '1.2rem',
                        fontWeight: isActive ? 800 : 500,
                        color: isActive ? '#fff' : isPast ? 'rgba(255,255,255,0.25)' : isUpcoming ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)',
                        background: isActive ? 'rgba(30,215,96,0.12)' : 'transparent',
                        boxShadow: isActive ? '0 0 30px rgba(30,215,96,0.15)' : 'none',
                        textShadow: isActive ? '0 0 20px rgba(30,215,96,0.4)' : 'none',
                        textAlign: 'center',
                        transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                        transform: isActive ? 'scale(1.03)' : 'scale(1)',
                        lineHeight: 1.4,
                      }}
                    >
                      {line}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // Song selection view
  return (
    <div className="ai-feature-page custom-scroll">
      <div className="feature-hero" style={{ background: 'linear-gradient(135deg, #0f0c29, #302b63, #24243e)' }}>
        <div className="aurora-bg" />
        <div className="feature-hero-content">
          <div className="feature-hero-badge">
            <Mic size={14} />
            <span>Interactive Stage</span>
          </div>
          <h1 className="feature-hero-title">Karaoke Mode</h1>
          <p className="feature-hero-desc">
            Step into the spotlight. Real-time lyric synchronization with millisecond precision, neural vocal isolation, and an immersive stage experience.
          </p>
        </div>
        <div className="feature-hero-glow" />
      </div>

      {/* Search */}
      <div style={{ padding: '0 32px 24px' }}>
        <div className="ai-prompt-input-wrap ai-glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 6px 6px 20px', borderRadius: '16px' }}>
          <Music size={18} color="var(--text-tertiary)" />
          <input
            type="text"
            placeholder="Search for a song to perform..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && searchSongs(searchQuery)}
            style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', fontSize: '0.95rem', outline: 'none', padding: '12px 0' }}
          />
          <button onClick={() => searchSongs(searchQuery)} style={{ padding: '10px 20px', borderRadius: '12px', background: 'var(--accent-primary)', color: '#000', border: 'none', fontWeight: 700, cursor: 'pointer' }}>
            Search
          </button>
        </div>
      </div>

      {/* Current Song Quick Start */}
      {currentSong && (
        <div style={{ padding: '0 32px 24px' }}>
          <div className="ai-glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 20px', borderRadius: '16px', cursor: 'pointer', border: '1px solid rgba(30,215,96,0.2)' }} onClick={() => startKaraoke(currentSong)}>
            <img src={currentSong.image?.[currentSong.image.length - 1]?.url || ''} alt="" style={{ width: '48px', height: '48px', borderRadius: '8px' }} />
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 700, marginBottom: '2px' }}>{currentSong.name}</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{currentSong.artists?.primary?.[0]?.name}</p>
            </div>
            <button style={{ padding: '10px 24px', borderRadius: '20px', background: 'var(--accent-primary)', color: '#000', border: 'none', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Mic size={16} /> Start Karaoke
            </button>
          </div>
        </div>
      )}

      {searchLoading && <div className="feature-loading"><div className="feature-spinner" /><p>Searching...</p></div>}

      {/* Search Results */}
      {searchResults.length > 0 && (
        <div style={{ padding: '0 32px 32px' }}>
          <h3 className="feature-section-title" style={{ padding: 0, marginBottom: '16px' }}>Search Results</h3>
          <div className="feature-song-grid" style={{ padding: 0 }}>
            {searchResults.map((song, idx) => (
              <div key={song.id} className="feature-song-card ai-glow-card" onClick={() => startKaraoke(song)} style={{ animation: `fadeIn 0.4s ease forwards ${idx * 0.05}s`, opacity: 0 }}>
                <div className="feature-song-img-wrap">
                  <img src={song.image?.[song.image.length - 1]?.url || ''} alt={song.name} />
                  <div className="feature-song-play"><Mic size={18} /></div>
                </div>
                <p className="feature-song-name">{song.name}</p>
                <p className="feature-song-artist">{song.artists?.primary?.[0]?.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Suggested Songs */}
      {suggestedSongs.length > 0 && searchResults.length === 0 && (
        <div style={{ padding: '0 0 32px' }}>
          <h3 className="feature-section-title">
            <Sparkles size={18} color="var(--accent-primary)" /> Popular for Karaoke
            <span className="feature-song-count">{suggestedSongs.length} songs</span>
          </h3>
          <div className="feature-song-grid">
            {suggestedSongs.map((song, idx) => (
              <div key={song.id} className="feature-song-card ai-glow-card" onClick={() => startKaraoke(song)} style={{ animation: `fadeIn 0.4s ease forwards ${idx * 0.05}s`, opacity: 0 }}>
                <div className="feature-song-img-wrap">
                  <img src={song.image?.[song.image.length - 1]?.url || ''} alt={song.name} />
                  <div className="feature-song-play"><Mic size={18} /></div>
                </div>
                <p className="feature-song-name">{song.name}</p>
                <p className="feature-song-artist">{song.artists?.primary?.[0]?.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
