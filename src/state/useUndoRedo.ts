import { useCallback, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function useUndoRedo<T>(initialValue: T, maxSteps = 50) {
  const [history, setHistory] = useState<HistoryState<T>>({
    past: [],
    present: initialValue,
    future: [],
  });

  const set = useCallback(
    (updater: T | ((prev: T) => T), recordHistory = true) => {
      setHistory((prev) => {
        const nextPresent =
          typeof updater === 'function' ? (updater as (p: T) => T)(prev.present) : updater;
        if (Object.is(nextPresent, prev.present)) return prev;
        if (!recordHistory) {
          return { ...prev, present: nextPresent };
        }
        const nextPast = [...prev.past, prev.present];
        if (nextPast.length > maxSteps) {
          nextPast.shift();
        }
        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [maxSteps]
  );

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const newPast = prev.past.slice(0, -1);
      return {
        past: newPast,
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const newFuture = prev.future.slice(1);
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: newFuture,
      };
    });
  }, []);

  const resetHistory = useCallback((freshValue: T) => {
    setHistory({
      past: [],
      present: freshValue,
      future: [],
    });
  }, []);

  return {
    state: history.present,
    set,
    undo,
    redo,
    resetHistory,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
