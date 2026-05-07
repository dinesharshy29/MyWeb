import { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import ContentArea from './components/ContentArea';
import PlayerBar from './components/PlayerBar';

function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  
  // Audio state
  const [currentSong, setCurrentSong] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [queue, setQueue] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [songDuration, setSongDuration] = useState(0);

  // Track playback duration for skip/replay detection
  const playbackStartRef = useRef(null);
  const previousSongRef = useRef(null);

  // Liked Songs — persisted in localStorage
  const [likedSongs, setLikedSongs] = useState(() => {
    try {
      const stored = localStorage.getItem('musiq-liked-songs');
      return stored ? JSON.parse(stored) : [];
    } catch { return []; }
  });

  // Enhanced Listening History — with skip/replay/playDuration metadata
  const [listeningHistory, setListeningHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('musiq-history') || '[]');
    } catch { return []; }
  });

  // Save liked songs to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('musiq-liked-songs', JSON.stringify(likedSongs));
  }, [likedSongs]);

  // Save listening history
  useEffect(() => {
    localStorage.setItem('musiq-history', JSON.stringify(listeningHistory));
  }, [listeningHistory]);

  const toggleLike = (song) => {
    if (!song) return;
    setLikedSongs(prev => {
      const exists = prev.some(s => s.id === song.id);
      if (exists) {
        return prev.filter(s => s.id !== song.id);
      } else {
        return [song, ...prev];
      }
    });
  };

  const isSongLiked = (song) => {
    if (!song) return false;
    return likedSongs.some(s => s.id === song.id);
  };

  useEffect(() => {
    const handleNav = () => setActiveTab('search');
    window.addEventListener('nav-search', handleNav);
    return () => window.removeEventListener('nav-search', handleNav);
  }, []);

  // Debounced search
  useEffect(() => {
    if (searchQuery.length < 2) {
      if (searchQuery.length === 0) setSearchResults([]);
      return;
    }

    const timer = setTimeout(() => {
      fetch(`https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(searchQuery)}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && data.data && data.data.results) {
            setSearchResults(data.data.results);
          } else {
            setSearchResults([]);
          }
          if (activeTab !== 'search') setActiveTab('search');
        })
        .catch(err => console.error('Error fetching search results', err));
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  /**
   * Finalize the previous song's history entry with playback metadata.
   * Called when switching to a new song or manually skipping.
   */
  const finalizeCurrentPlayback = useCallback((wasSkipped = false) => {
    if (!previousSongRef.current || !playbackStartRef.current) return;

    const playDuration = (Date.now() - playbackStartRef.current) / 1000; // seconds
    const songTotalDuration = parseInt(previousSongRef.current.duration) || 240;
    const playRatio = playDuration / songTotalDuration;

    // Determine skip: played less than 30% of the song
    const skipped = wasSkipped || playRatio < 0.3;
    // Determine replay: this is tracked separately when user explicitly replays

    setListeningHistory(prev => {
      const updated = [...prev];
      // Find the most recent entry for this song and enrich it
      const idx = updated.findIndex(h => h.song.id === previousSongRef.current.id);
      if (idx !== -1) {
        updated[idx] = {
          ...updated[idx],
          playDuration: Math.round(playDuration),
          skipped,
          playRatio: Math.round(playRatio * 100) / 100,
        };
      }
      return updated;
    });
  }, []);

  const togglePlay = () => {
    if (currentSong) {
      setIsPlaying(!isPlaying);
    }
  };

  const playSong = useCallback((song, playlist = null) => {
    // Finalize previous song's playback data
    if (previousSongRef.current && previousSongRef.current.id !== song.id) {
      finalizeCurrentPlayback(false);
    }

    // Check if this is a replay (same song played again)
    const isReplay = previousSongRef.current?.id === song.id;

    // Record in listening history
    setListeningHistory(prev => {
      if (isReplay) {
        // Mark the existing entry as replayed
        const updated = [...prev];
        const idx = updated.findIndex(h => h.song.id === song.id);
        if (idx !== -1) {
          updated[idx] = { ...updated[idx], replayed: true, replayCount: (updated[idx].replayCount || 1) + 1 };
        }
        return updated;
      }

      const entry = {
        song,
        timestamp: Date.now(),
        playDuration: 0,
        skipped: false,
        replayed: false,
        replayCount: 0,
        playRatio: 0,
      };
      const filtered = prev.filter(h => h.song.id !== song.id);
      return [entry, ...filtered].slice(0, 200);
    });

    // Track playback start
    playbackStartRef.current = Date.now();
    previousSongRef.current = song;

    setCurrentSong(song);
    setIsPlaying(true);
    if (playlist) {
      setQueue(playlist);
    } else if (searchResults.length > 0) {
      setQueue(searchResults);
    }
    if (activeTab === 'search' || activeTab === 'home') {
      setActiveTab('song-details');
    }
  }, [activeTab, searchResults, finalizeCurrentPlayback]);

  const playNext = useCallback(() => {
    if (!currentSong || queue.length === 0) return;

    // Mark as skipped if played less than 30%
    finalizeCurrentPlayback(true);

    const currentIndex = queue.findIndex(s => s.id === currentSong.id);
    if (currentIndex !== -1 && currentIndex < queue.length - 1) {
      playSong(queue[currentIndex + 1], queue);
    }
  }, [currentSong, queue, finalizeCurrentPlayback, playSong]);

  const playPrevious = useCallback(() => {
    if (!currentSong || queue.length === 0) return;
    const currentIndex = queue.findIndex(s => s.id === currentSong.id);
    if (currentIndex > 0) {
      playSong(queue[currentIndex - 1], queue);
    }
  }, [currentSong, queue, playSong]);

  /**
   * Called when a song naturally ends (not skipped).
   * Finalizes playback with skipped=false.
   */
  const handleSongEnd = useCallback(() => {
    finalizeCurrentPlayback(false);
    // Auto-play next
    if (currentSong && queue.length > 0) {
      const currentIndex = queue.findIndex(s => s.id === currentSong.id);
      if (currentIndex !== -1 && currentIndex < queue.length - 1) {
        playSong(queue[currentIndex + 1], queue);
      }
    }
  }, [currentSong, queue, finalizeCurrentPlayback, playSong]);

  return (
    <div className="app-container">
      <main className="main-content">
        <Sidebar 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
          likedCount={likedSongs.length}
        />
        
        <ContentArea 
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchResults={searchResults}
          currentSong={currentSong}
          isPlaying={isPlaying}
          togglePlay={togglePlay}
          playSong={playSong}
          currentTime={currentTime}
          songDuration={songDuration}
          likedSongs={likedSongs}
          toggleLike={toggleLike}
          isSongLiked={isSongLiked}
          queue={queue}
          playNext={playNext}
          listeningHistory={listeningHistory}
        />
      </main>

      <PlayerBar 
        currentSong={currentSong}
        isPlaying={isPlaying}
        togglePlay={togglePlay}
        playNext={playNext}
        playPrevious={playPrevious}
        onTimeUpdate={(time, dur) => { setCurrentTime(time); setSongDuration(dur); }}
        onSongEnd={handleSongEnd}
        isLiked={isSongLiked(currentSong)}
        toggleLike={() => toggleLike(currentSong)}
      />
    </div>
  );
}

export default App;
