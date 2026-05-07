import { useState, useEffect } from 'react';
import { parseLRC } from '../utils/lyricParser';

export default function useLyricSync(song, isPlaying) {
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [parsedLyrics, setParsedLyrics] = useState([]);

  useEffect(() => {
    if (song?.lyrics) {
      setParsedLyrics(parseLRC(song.lyrics));
    }
  }, [song]);

  useEffect(() => {
    if (!isPlaying) return;
    // Enhanced LRC Interval Logic Stub
    const interval = setInterval(() => {
      // Mock tracking progress
      setCurrentLineIndex((prev) => (prev + 1 < parsedLyrics.length ? prev + 1 : prev));
    }, 2000);
    return () => clearInterval(interval);
  }, [isPlaying, parsedLyrics]);

  return { currentLineIndex, parsedLyrics };
}
