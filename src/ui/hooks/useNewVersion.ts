import { useEffect } from "react";
import { watchForNewVersion } from "@/client/platform";
import { useToast } from "../components/Toasts";

// Not in a development build: its files change at every edit.
export function useNewVersion() {
  const toast = useToast();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    watchForNewVersion((reload) =>
      toast("A new version of Accords is ready.", {
        label: "Reload",
        run: reload,
      }),
    ).catch(console.error);
  }, [toast]);
}
