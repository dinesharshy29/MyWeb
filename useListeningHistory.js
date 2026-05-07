import { useState, useCallback } from 'react';

export default function useListeningHistory() {
  const [history, setHistory] = useState([]);

  const addTrackToHistory = useCallback((track, explicitSignal = false) => {
    setHistory(prev => {
      // Keep last 50 songs, weight explicit signals heavier
      const updatedHistory = [{ track, explicitSignal }, ...prev].slice(0, 50);
      return updatedHistory;
    });
  }, []);

  const calculateUserVector = () => {
    // Computes average/weighted vector from history
    return [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]; // 12-dimensional stub
  };

  return { history, addTrackToHistory, calculateUserVector };
}
