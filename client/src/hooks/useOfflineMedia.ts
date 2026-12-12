import { useEffect, useState } from "react";

const MEDIA_CACHE = "medad-media-v1";

export function useOfflineMedia(url?: string | null) {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    if (!url || !("caches" in window)) return;
    void caches.open(MEDIA_CACHE).then(cache => cache.match(url, { ignoreVary: true })).then(response => {
      if (active && response) setSaved(true);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [url]);

  const saveOffline = async () => {
    if (!url || !("caches" in window)) throw new Error("الحفظ دون اتصال غير متاح في هذا المتصفح.");
    setSaving(true);
    try {
      const response = await fetch(url, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error("تعذر تحميل التسجيل للحفظ دون اتصال.");
      const cache = await caches.open(MEDIA_CACHE);
      await cache.put(url, response.clone());
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return { saved, saving, saveOffline };
}
