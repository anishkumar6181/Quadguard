import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

/**
 * Polls an async fetcher at a fixed interval without overlapping in-flight
 * requests, cleans up on unmount, and clearly tracks stale/error states.
 */
export function usePolling(fetcher, intervalMs = 5000, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const isMountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const abortRef = useRef(null);
  const hasLoadedRef = useRef(false);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const execute = useCallback(async ({ isBackground = false } = {}) => {
    if (inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;

    if (!hasLoadedRef.current && !isBackground) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const result = await fetcherRef.current(controller.signal);
      if (!isMountedRef.current) return;

      setData(result);
      setError("");
      setLastUpdated(new Date());
      hasLoadedRef.current = true;
    } catch (err) {
      if (
        !isMountedRef.current ||
        axios.isCancel(err) ||
        err?.name === "CanceledError"
      ) {
        return;
      }

      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Unable to reach backend API.";
      setError(message);
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetcherRef.current = fetcher;
    execute({ isBackground: false });

    const timerId = setInterval(() => {
      execute({ isBackground: true });
    }, intervalMs);

    return () => {
      isMountedRef.current = false;
      clearInterval(timerId);
      if (abortRef.current) {
        abortRef.current.abort();
      }
      inFlightRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [execute, intervalMs, ...deps]);

  const refresh = useCallback(() => {
    execute({ isBackground: hasLoadedRef.current });
  }, [execute]);

  return {
    data,
    loading,
    isRefreshing,
    error,
    isStale: Boolean(error && data !== null),
    lastUpdated,
    refresh,
  };
}
