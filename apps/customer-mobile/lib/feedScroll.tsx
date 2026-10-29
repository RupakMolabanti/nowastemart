import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform } from "react-native";

type Listener = (y: number) => void;

type FeedScrollApi = {
  subscribe: (listener: Listener) => () => void;
  publish: (y: number) => void;
};

const FeedScrollContext = createContext<FeedScrollApi | null>(null);

export function useFeedScrollApi(): FeedScrollApi {
  const listeners = useRef(new Set<Listener>());
  return useMemo(
    () => ({
      subscribe(listener: Listener) {
        listeners.current.add(listener);
        return () => {
          listeners.current.delete(listener);
        };
      },
      publish(y: number) {
        listeners.current.forEach((listener) => listener(y));
      },
    }),
    []
  );
}

export function FeedScrollProvider({
  api,
  children,
}: {
  api: FeedScrollApi;
  children: ReactNode;
}) {
  return <FeedScrollContext.Provider value={api}>{children}</FeedScrollContext.Provider>;
}

/** Scroll offset of the main feed, updated only when the user has moved a meaningful distance. */
export function useFeedScrollY() {
  const api = useContext(FeedScrollContext);
  const [y, setY] = useState(0);
  useEffect(() => {
    if (!api || Platform.OS !== "ios") return;
    return api.subscribe((next) => {
      setY((prev) => (Math.abs(prev - next) < 140 ? prev : next));
    });
  }, [api]);
  return y;
}
