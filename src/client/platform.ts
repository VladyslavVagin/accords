import "client-only";

type Persistence = Pick<StorageManager, "persist" | "persisted">;

// Without it the browser may clear the songs and unsent edits when space runs low.
export async function keepStorage(
  storage: Persistence | undefined = navigator.storage,
) {
  if (!storage) return false;
  return (await storage.persisted()) || storage.persist();
}
