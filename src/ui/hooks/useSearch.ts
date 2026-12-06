import { useDeferredValue, useEffect, useMemo } from "react";
import type { LocalSong } from "@/client/db";
import { searchIndex } from "@/client/search-index";
import { foldForSearch, words } from "@/domain/search-text";

// One index for the app, kept while screens come and go. A search brings it up to date with
// the songs it is given, so a render React throws away does no harm.
const index = searchIndex();

// The hits for the query, null when there is nothing to look for. The list follows the
// typing a moment later, so the letters never wait for it.
export function useSearch(songs: LocalSong[], query: string) {
  const deferred = useDeferredValue(query);
  // Indexed in slices while the app is idle, so neither a tap nor the first letter typed waits
  // for it.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const slice = () => {
      if (!index.update(songs, performance.now() + 10)) {
        timer = setTimeout(slice);
      }
    };
    timer = setTimeout(slice);
    return () => clearTimeout(timer);
  }, [songs]);
  // The words typed, so a space or a capital more finds the same songs without searching again.
  const text = words(foldForSearch(deferred)).join(" ");
  return useMemo(() => index.search(songs, text), [songs, text]);
}
