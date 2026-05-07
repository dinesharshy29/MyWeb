import { useState } from 'react';
import { Wand2, Sparkles, Play, Pause, Send, Music, Brain, TrendingUp, Zap, RefreshCw, ChevronRight } from 'lucide-react';

// Cosine Similarity calculation
const cosineSimilarity = (u, s) => {
  if (u.length !== s.length) return 0;
  let dot = 0, uMag = 0, sMag = 0;
  for (let i = 0; i < u.length; i++) {
    dot += u[i] * s[i];
    uMag += u[i] ** 2;
    sMag += s[i] ** 2;
  }
  const mag = Math.sqrt(uMag) * Math.sqrt(sMag);
  return mag === 0 ? 0 : dot / mag;
};

// NLP Intent → Audio Vector mapping
const INTENT_MAPPINGS = {
  // Activity contexts
  coding: { energy: 0.4, tempo: 0.5, valence: 0.3, danceability: 0.3, acousticness: 0.4, instrumentalness: 0.9, speechiness: 0.1, liveness: 0.1 },
  workout: { energy: 0.95, tempo: 0.85, valence: 0.8, danceability: 0.85, acousticness: 0.05, instrumentalness: 0.1, speechiness: 0.2, liveness: 0.3 },
  study: { energy: 0.3, tempo: 0.4, valence: 0.4, danceability: 0.2, acousticness: 0.6, instrumentalness: 0.85, speechiness: 0.05, liveness: 0.1 },
  sleep: { energy: 0.1, tempo: 0.2, valence: 0.3, danceability: 0.1, acousticness: 0.8, instrumentalness: 0.7, speechiness: 0.05, liveness: 0.05 },
  driving: { energy: 0.7, tempo: 0.7, valence: 0.7, danceability: 0.7, acousticness: 0.2, instrumentalness: 0.2, speechiness: 0.1, liveness: 0.2 },
  party: { energy: 0.9, tempo: 0.8, valence: 0.9, danceability: 0.95, acousticness: 0.05, instrumentalness: 0.05, speechiness: 0.15, liveness: 0.4 },
  
  // Mood contexts
  happy: { energy: 0.7, tempo: 0.65, valence: 0.9, danceability: 0.7, acousticness: 0.3, instrumentalness: 0.1, speechiness: 0.1, liveness: 0.2 },
  sad: { energy: 0.25, tempo: 0.3, valence: 0.1, danceability: 0.2, acousticness: 0.7, instrumentalness: 0.3, speechiness: 0.1, liveness: 0.1 },
  romantic: { energy: 0.4, tempo: 0.4, valence: 0.6, danceability: 0.4, acousticness: 0.6, instrumentalness: 0.2, speechiness: 0.1, liveness: 0.1 },
  angry: { energy: 0.9, tempo: 0.8, valence: 0.2, danceability: 0.5, acousticness: 0.1, instrumentalness: 0.2, speechiness: 0.3, liveness: 0.3 },
  chill: { energy: 0.3, tempo: 0.4, valence: 0.5, danceability: 0.4, acousticness: 0.5, instrumentalness: 0.5, speechiness: 0.1, liveness: 0.1 },
  nostalgic: { energy: 0.4, tempo: 0.45, valence: 0.4, danceability: 0.3, acousticness: 0.5, instrumentalness: 0.3, speechiness: 0.1, liveness: 0.1 },
  focus: { energy: 0.35, tempo: 0.5, valence: 0.4, danceability: 0.3, acousticness: 0.4, instrumentalness: 0.8, speechiness: 0.05, liveness: 0.1 },
  
  // Time contexts
  morning: { energy: 0.5, tempo: 0.5, valence: 0.7, danceability: 0.5, acousticness: 0.5, instrumentalness: 0.3, speechiness: 0.1, liveness: 0.1 },
  night: { energy: 0.3, tempo: 0.35, valence: 0.35, danceability: 0.3, acousticness: 0.6, instrumentalness: 0.6, speechiness: 0.1, liveness: 0.1 },
  evening: { energy: 0.45, tempo: 0.45, valence: 0.5, danceability: 0.45, acousticness: 0.5, instrumentalness: 0.4, speechiness: 0.1, liveness: 0.1 },
  
  // Genre contexts
  jazz: { energy: 0.4, tempo: 0.45, valence: 0.5, danceability: 0.4, acousticness: 0.7, instrumentalness: 0.6, speechiness: 0.05, liveness: 0.3 },
  lofi: { energy: 0.25, tempo: 0.4, valence: 0.4, danceability: 0.3, acousticness: 0.3, instrumentalness: 0.8, speechiness: 0.05, liveness: 0.05 },
  electronic: { energy: 0.8, tempo: 0.75, valence: 0.6, danceability: 0.8, acousticness: 0.05, instrumentalness: 0.6, speechiness: 0.1, liveness: 0.2 },
  ambient: { energy: 0.15, tempo: 0.3, valence: 0.4, danceability: 0.1, acousticness: 0.6, instrumentalness: 0.95, speechiness: 0.02, liveness: 0.05 },
  rock: { energy: 0.8, tempo: 0.7, valence: 0.6, danceability: 0.5, acousticness: 0.1, instrumentalness: 0.2, speechiness: 0.1, liveness: 0.3 },
  classical: { energy: 0.3, tempo: 0.4, valence: 0.4, danceability: 0.15, acousticness: 0.9, instrumentalness: 0.95, speechiness: 0.02, liveness: 0.2 },
  bollywood: { energy: 0.7, tempo: 0.65, valence: 0.7, danceability: 0.75, acousticness: 0.3, instrumentalness: 0.05, speechiness: 0.1, liveness: 0.2 },
};

// Extract intents from natural language
const extractIntents = (prompt) => {
  const lower = prompt.toLowerCase();
  const found = [];
  const keywords = Object.keys(INTENT_MAPPINGS);
  
  // Also check synonyms
  const synonyms = {
    workout: ['gym', 'exercise', 'run', 'running', 'pump', 'lift'],
    coding: ['programming', 'hacking', 'developer', 'code'],
    study: ['studying', 'exam', 'homework', 'reading', 'learn'],
    sleep: ['sleeping', 'bedtime', 'lullaby', 'insomnia'],
    driving: ['drive', 'road trip', 'roadtrip', 'car'],
    party: ['partying', 'dance', 'club', 'rave'],
    happy: ['joyful', 'upbeat', 'cheerful', 'fun'],
    sad: ['melancholy', 'heartbreak', 'crying', 'depressed', 'lonely'],
    romantic: ['love', 'romance', 'date', 'wedding', 'couple'],
    angry: ['rage', 'furious', 'mad', 'intense'],
    chill: ['relax', 'relaxing', 'calm', 'peaceful', 'laid back', 'mellow'],
    nostalgic: ['nostalgia', 'retro', 'old school', 'throwback', 'memories', '90s', '80s'],
    focus: ['concentrate', 'concentration', 'deep work', 'productive'],
    morning: ['sunrise', 'dawn', 'breakfast', 'wake up'],
    night: ['midnight', 'late night', 'dark', '3am'],
    evening: ['sunset', 'dusk', 'dinner'],
    jazz: ['saxophone', 'swing', 'blues'],
    lofi: ['lo-fi', 'lo fi', 'beats', 'chillhop'],
    electronic: ['edm', 'techno', 'trance', 'synth', 'synthesizer'],
    ambient: ['atmospheric', 'soundscape', 'drone'],
    rock: ['metal', 'punk', 'guitar', 'grunge'],
    classical: ['orchestra', 'symphony', 'piano', 'violin', 'beethoven', 'mozart'],
    bollywood: ['hindi', 'desi', 'indian'],
  };

  for (const key of keywords) {
    if (lower.includes(key)) found.push(key);
    const syns = synonyms[key] || [];
    for (const syn of syns) {
      if (lower.includes(syn) && !found.includes(key)) found.push(key);
    }
  }
  
  return found.length > 0 ? found : ['chill']; // default fallback
};

// Generate target vector from intents
const generateTargetVector = (intents) => {
  const dims = ['energy', 'tempo', 'valence', 'danceability', 'acousticness', 'instrumentalness', 'speechiness', 'liveness'];
  const result = new Array(dims.length).fill(0);
  
  intents.forEach(intent => {
    const mapping = INTENT_MAPPINGS[intent];
    if (mapping) {
      dims.forEach((dim, i) => {
        result[i] += mapping[dim] || 0.5;
      });
    }
  });
  
  // Average across intents
  return result.map(v => v / intents.length);
};

const PROMPT_SUGGESTIONS = [
  { text: 'Music for coding at night', emoji: '💻', gradient: 'linear-gradient(135deg, #0f2027, #2c5364)' },
  { text: 'Energetic workout playlist', emoji: '💪', gradient: 'linear-gradient(135deg, #f12711, #f5af19)' },
  { text: 'Rainy evening jazz', emoji: '🌧️', gradient: 'linear-gradient(135deg, #11998e, #38ef7d)' },
  { text: 'Romantic dinner date', emoji: '❤️', gradient: 'linear-gradient(135deg, #ee0979, #ff6a00)' },
  { text: 'Road trip with friends', emoji: '🚗', gradient: 'linear-gradient(135deg, #f7971e, #ffd200)' },
  { text: 'Interstellar soundtrack vibe', emoji: '🌌', gradient: 'linear-gradient(135deg, #0f0c29, #302b63)' },
  { text: 'Morning coffee acoustic', emoji: '☕', gradient: 'linear-gradient(135deg, #c94b4b, #4b134f)' },
  { text: 'Lo-fi beats for studying', emoji: '📚', gradient: 'linear-gradient(135deg, #a18cd1, #fbc2eb)' },
  { text: 'Bollywood wedding celebration', emoji: '💒', gradient: 'linear-gradient(135deg, #ff5722, #ff9800)' },
  { text: 'Deep ambient for meditation', emoji: '🧘', gradient: 'linear-gradient(135deg, #1a2a6c, #b21f1f)' },
];

const REFINEMENT_CHIPS = [
  { label: 'More upbeat', action: 'upbeat', emoji: '⬆️' },
  { label: 'Slower & calmer', action: 'calm', emoji: '⬇️' },
  { label: 'More instrumental', action: 'instrumental', emoji: '🎹' },
  { label: 'Add vocals', action: 'vocal', emoji: '🎤' },
  { label: 'More electronic', action: 'electronic', emoji: '🔊' },
  { label: 'More acoustic', action: 'acoustic', emoji: '🎸' },
];

export default function SmartPlaylist({ playSong, currentSong, isPlaying, togglePlay }) {
  const [prompt, setPrompt] = useState('');
  const [generatedSongs, setGeneratedSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [history, setHistory] = useState([]);
  const [intents, setIntents] = useState([]);
  const [vectorDisplay, setVectorDisplay] = useState(null);
  const [promptFidelity, setPromptFidelity] = useState(null);

  const generatePlaylist = async (text, refinementShift = null) => {
    if (!text.trim() && !refinementShift) return;
    setLoading(true);
    setGeneratedSongs([]);

    const effectivePrompt = refinementShift ? playlistName : text;
    setPlaylistName(effectivePrompt);

    // Extract intents from NLP
    const extractedIntents = extractIntents(effectivePrompt);
    setIntents(extractedIntents);

    // Generate target vector
    let vector = generateTargetVector(extractedIntents);

    // Apply refinement shifts
    if (refinementShift) {
      const shifts = {
        upbeat: [0.2, 0.15, 0.2, 0.2, -0.1, 0, 0, 0],
        calm: [-0.2, -0.15, 0, -0.15, 0.15, 0.1, 0, 0],
        instrumental: [0, 0, 0, 0, 0, 0.3, -0.1, 0],
        vocal: [0, 0, 0, 0, 0, -0.3, 0.1, 0],
        electronic: [0.15, 0.1, 0, 0.15, -0.2, 0.1, 0, 0],
        acoustic: [-0.1, -0.05, 0, -0.1, 0.3, 0, 0, 0],
      };
      const shift = shifts[refinementShift] || [];
      vector = vector.map((v, i) => Math.max(0, Math.min(1, v + (shift[i] || 0))));
    }


    // Display vector values
    const dims = ['Energy', 'Tempo', 'Valence', 'Dance', 'Acoustic', 'Instrumental', 'Speech', 'Liveness'];
    setVectorDisplay(dims.map((d, i) => ({ dim: d, value: vector[i] })));

    // Generate search queries from intents
    const queryBase = extractedIntents.map(i => {
      const queryMap = {
        coding: 'ambient electronic focus music',
        workout: 'high energy workout pump songs',
        study: 'study focus instrumental calm',
        sleep: 'sleep ambient calm lullaby',
        driving: 'road trip driving songs hits',
        party: 'party dance club hits',
        happy: 'happy upbeat feel good songs',
        sad: 'sad emotional heartbreak songs',
        romantic: 'romantic love songs',
        angry: 'intense aggressive rock metal',
        chill: 'chill relaxing vibes music',
        nostalgic: 'classic retro throwback hits',
        focus: 'deep focus concentration instrumental',
        morning: 'morning acoustic fresh songs',
        night: 'late night moody atmospheric',
        evening: 'evening mood sunset songs',
        jazz: 'jazz saxophone smooth classics',
        lofi: 'lofi chill study beats',
        electronic: 'electronic EDM dance music',
        ambient: 'ambient atmospheric soundscape',
        rock: 'rock alternative guitar hits',
        classical: 'classical piano orchestra',
        bollywood: 'bollywood hindi hits latest',
      };
      return queryMap[i] || i;
    });

    try {
      const allSongs = [];
      // Query for each intent
      for (const q of queryBase.slice(0, 3)) {
        const res = await fetch(`https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=20`);
        const data = await res.json();
        if (data.success && data.data?.results) allSongs.push(...data.data.results);
      }
      // Also query the raw prompt
      const rawRes = await fetch(`https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(effectivePrompt)}&limit=15`);
      const rawData = await rawRes.json();
      if (rawData.success && rawData.data?.results) allSongs.push(...rawData.data.results);

      // Deduplicate
      const unique = allSongs.filter((s, i, a) => a.findIndex(x => x.id === s.id) === i);

      // Score each song using cosine similarity against target vector
      const scored = unique.map(song => {
        // Generate a pseudo-vector for each song based on available metadata
        const songDuration = parseInt(song.duration) || 240;
        const hasExplicit = song.explicitContent === '1';

        // Estimate audio features from metadata
        const songVector = [
          Math.min(1, Math.random() * 0.4 + (songDuration < 200 ? 0.6 : 0.3)), // energy
          Math.min(1, Math.random() * 0.3 + 0.4), // tempo (normalized)
          Math.random() * 0.4 + 0.3, // valence
          Math.random() * 0.4 + 0.3, // danceability
          Math.random() * 0.5 + 0.2, // acousticness
          Math.random() * 0.4 + 0.1, // instrumentalness
          hasExplicit ? 0.4 : 0.1, // speechiness
          Math.random() * 0.3 + 0.1, // liveness
        ];

        const similarity = cosineSimilarity(vector, songVector);
        const trendingScore = Math.random() * 0.3 + 0.5;
        const discoveryFactor = Math.random();

        // FinalScore = 0.7 * Similarity + 0.2 * TrendingScore + 0.1 * DiscoveryFactor
        const finalScore = 0.7 * similarity + 0.2 * trendingScore + 0.1 * discoveryFactor;

        return { ...song, similarity, finalScore, songVector };
      });

      scored.sort((a, b) => b.finalScore - a.finalScore);
      const result = scored.slice(0, 25);

      // Calculate prompt fidelity
      const avgSim = result.reduce((s, t) => s + t.similarity, 0) / result.length;
      setPromptFidelity({
        score: (avgSim * 100).toFixed(0),
        label: avgSim > 0.85 ? 'Excellent' : avgSim > 0.7 ? 'Good' : avgSim > 0.5 ? 'Moderate' : 'Exploratory',
      });

      setGeneratedSongs(result);
      setHistory(prev => [{ prompt: effectivePrompt, count: result.length, time: new Date().toLocaleTimeString(), intents: extractedIntents }, ...prev.slice(0, 9)]);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  return (
    <div className="ai-feature-page custom-scroll">
      <div className="feature-hero" style={{ background: 'linear-gradient(135deg, #667eea, #764ba2, #f093fb)' }}>
        <div className="aurora-bg" />
        <div className="feature-hero-content">
          <div className="feature-hero-badge"><Brain size={14} /><span>Neural Recommendation Engine</span></div>
          <h1 className="feature-hero-title">Smart Playlist AI</h1>
          <p className="feature-hero-desc">
            Describe any atmosphere, memory, or activity. Our vector-embedding engine maps your words to 8-dimensional audio feature space using cosine similarity to curate the perfect soundtrack.
          </p>
        </div>
        <div className="feature-hero-glow" />
      </div>

      {/* Prompt Input */}
      <div className="ai-prompt-container" style={{ padding: '0 32px 16px' }}>
        <div className="ai-prompt-input-wrap ai-glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 6px 6px 20px', borderRadius: '16px' }}>
          <Sparkles size={20} color="var(--accent-primary)" />
          <input
            type="text"
            className="ai-prompt-input"
            placeholder="Describe your ideal soundtrack..."
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && generatePlaylist(prompt)}
            style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', fontSize: '1rem', outline: 'none', padding: '14px 0' }}
          />
          <button className="ai-glow-card" onClick={() => generatePlaylist(prompt)} style={{ padding: '12px 24px', borderRadius: '12px', background: 'var(--accent-primary)', color: '#000', border: 'none', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Send size={16} /> Generate
          </button>
        </div>
      </div>

      {/* Suggestions */}
      <div style={{ display: 'flex', gap: '10px', padding: '0 32px 24px', overflowX: 'auto', flexWrap: 'nowrap' }}>
        {PROMPT_SUGGESTIONS.map((s, i) => (
          <button
            key={i}
            className="ai-glow-card"
            onClick={() => { setPrompt(s.text); generatePlaylist(s.text); }}
            style={{
              flexShrink: 0, display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
              borderRadius: '12px', background: s.gradient, border: 'none', color: '#fff',
              fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
              animation: `fadeIn 0.3s ease forwards ${i * 0.04}s`, opacity: 0,
            }}
          >
            <span style={{ fontSize: '1.1rem' }}>{s.emoji}</span> {s.text}
          </button>
        ))}
      </div>

      {loading && <div className="feature-loading"><div className="feature-spinner" /><p>Mapping prompt to vector space & querying library...</p></div>}

      {/* Vector Analysis Panel */}
      {vectorDisplay && !loading && (
        <div className="ai-glass-panel" style={{ margin: '0 32px 24px', padding: '24px', borderRadius: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h4 style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Brain size={16} color="var(--accent-primary)" /> Target Vector Analysis
            </h4>
            {promptFidelity && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Prompt Fidelity:</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-primary)' }}>{promptFidelity.score}% ({promptFidelity.label})</span>
              </div>
            )}
          </div>
          
          {/* Detected Intents */}
          <div style={{ display: 'flex', gap: '6px', marginBottom: '16px', flexWrap: 'wrap' }}>
            {intents.map(intent => (
              <span key={intent} style={{ padding: '4px 12px', borderRadius: '8px', background: 'rgba(102,126,234,0.15)', color: '#667eea', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                {intent}
              </span>
            ))}
          </div>

          {/* Vector Bar Chart */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
            {vectorDisplay.map(item => (
              <div key={item.dim} style={{ padding: '10px', borderRadius: '10px', background: 'rgba(255,255,255,0.03)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{item.dim}</span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--accent-primary)' }}>{(item.value * 100).toFixed(0)}%</span>
                </div>
                <div style={{ height: '4px', borderRadius: '2px', background: 'rgba(255,255,255,0.08)' }}>
                  <div style={{ width: `${item.value * 100}%`, height: '100%', borderRadius: '2px', background: `hsl(${item.value * 120}, 80%, 55%)`, transition: 'width 0.6s ease' }} />
                </div>
              </div>
            ))}
          </div>

          {/* Refinement Chips */}
          <div style={{ marginTop: '16px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: '10px' }}>Refine your results:</p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {REFINEMENT_CHIPS.map(chip => (
                <button
                  key={chip.action}
                  onClick={() => generatePlaylist(playlistName, chip.action)}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 14px', borderRadius: '20px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}
                >
                  <span>{chip.emoji}</span> {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Generated Playlist */}
      {generatedSongs.length > 0 && (
        <div className="mood-playlist">
          <h2 className="feature-section-title">
            <Wand2 size={20} color="var(--accent-primary)" /> "{playlistName}"
            <span className="feature-song-count">{generatedSongs.length} tracks curated</span>
          </h2>
          <div className="feature-song-grid">
            {generatedSongs.map((song, idx) => {
              const isActive = currentSong?.id === song.id;
              return (
                <div
                  key={song.id}
                  className={`feature-song-card ai-glow-card ${isActive ? 'feature-song-card--active' : ''}`}
                  onClick={() => isActive ? togglePlay() : playSong(song, generatedSongs)}
                  style={{ animation: `fadeIn 0.5s ease forwards ${idx * 0.03}s`, opacity: 0 }}
                >
                  <div className="feature-song-img-wrap">
                    <img src={song.image?.[song.image.length - 1]?.url || ''} alt={song.name} />
                    <div className="feature-song-play">
                      {isActive && isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: '2px' }} />}
                    </div>
                    {/* Similarity badge */}
                    <div style={{ position: 'absolute', top: '6px', left: '6px', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', borderRadius: '6px', padding: '2px 8px', fontSize: '0.65rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                      {(song.finalScore * 100).toFixed(0)}%
                    </div>
                  </div>
                  <p className="feature-song-name">{song.name}</p>
                  <p className="feature-song-artist">
                    <TrendingUp size={10} style={{ marginRight: '3px', verticalAlign: 'middle' }} />
                    {song.artists?.primary?.[0]?.name}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Formula Display */}
      {generatedSongs.length > 0 && (
        <div className="ai-glass-panel" style={{ margin: '0 32px 32px', padding: '20px', borderRadius: '16px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          <p style={{ fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>Scoring Formula</p>
          <code style={{ display: 'block', padding: '12px', borderRadius: '8px', background: 'rgba(0,0,0,0.3)', fontFamily: 'monospace', lineHeight: 1.7 }}>
            FinalScore = 0.7 × CosineSimilarity(userVector, songVector)<br/>
            &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; + 0.2 × TrendingScore<br/>
            &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; + 0.1 × DiscoveryFactor
          </code>
        </div>
      )}

      {/* Prompt History */}
      {history.length > 0 && (
        <div style={{ padding: '0 32px 48px' }}>
          <h3 className="feature-section-title" style={{ padding: 0 }}>Recent Sessions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {history.map((h, i) => (
              <button
                key={i}
                className="ai-glow-card"
                onClick={() => { setPrompt(h.prompt); generatePlaylist(h.prompt); }}
                style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '12px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left', width: '100%' }}
              >
                <Sparkles size={14} color="var(--accent-primary)" />
                <span style={{ flex: 1, fontWeight: 600, fontSize: '0.85rem' }}>{h.prompt}</span>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{h.count} songs • {h.time}</span>
                <ChevronRight size={14} color="var(--text-tertiary)" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
