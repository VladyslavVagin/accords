import { useDeferredValue, useMemo } from "react";
import type { LocalSong } from "@/client/db";
import { songSearch } from "@/client/search-index";

// One index for the app, so it is not built again each time the library shows. A search
// brings it up to date with the songs it is given, so one React drops does no harm.
const search = songSearch();

// The hits for the query, null when there is nothing to look for. The list follows the
// typing a moment later, so the letters never wait for it.
export function useSearch(songs: LocalSong[], query: string) {
  const deferred = useDeferredValue(query);
  return useMemo(() => search(songs, deferred), [songs, deferred]);
}
