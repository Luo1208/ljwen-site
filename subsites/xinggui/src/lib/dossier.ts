import { useCallback, useEffect, useState } from "react";

const IDS_KEY = "orbitmanual_lab_v1_dossier_ids";
const NOTES_KEY = "orbitmanual_lab_v1_dossier_notes";
const DEFAULT_IDS = ["jwst", "voyager1", "tianwen1"];

const memoryFallback = new Map<string, string>();

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key) ?? memoryFallback.get(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  const raw = JSON.stringify(value);
  memoryFallback.set(key, raw);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // Private browsing or quota full: memory fallback remains live.
  }
}

export function useDossier() {
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readJson<string[]>(IDS_KEY, DEFAULT_IDS)
  );
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    readJson<Record<string, string>>(NOTES_KEY, {
      jwst: "日地 L2 点 150 万 km，单程光时 5.00 s，18 块镀金铍六边形主镜。",
      voyager1: "已飞越日球层顶进入星际介质，距地球超 248 亿 km，单程信号近 23 小时。",
    })
  );

  useEffect(() => {
    writeJson(IDS_KEY, savedIds);
  }, [savedIds]);

  useEffect(() => {
    writeJson(NOTES_KEY, notes);
  }, [notes]);

  const toggleSave = useCallback((id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev]
    );
  }, []);

  const isSaved = useCallback((id: string) => savedIds.includes(id), [savedIds]);

  const updateNote = useCallback((id: string, text: string) => {
    setNotes((prev) => ({ ...prev, [id]: text }));
  }, []);

  const clearAll = useCallback(() => {
    setSavedIds([]);
  }, []);

  const restoreIds = useCallback((ids: string[]) => {
    setSavedIds(ids);
  }, []);

  return {
    savedIds,
    notes,
    toggleSave,
    isSaved,
    updateNote,
    clearAll,
    restoreIds,
  };
}
