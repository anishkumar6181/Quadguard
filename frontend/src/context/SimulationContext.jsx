import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import axios from "axios";

import { quadguardApi } from "../services/api";
import { SimulationContext } from "./simulationStore";

export function SimulationProvider({ children }) {
  // Default to "latest" ("Latest — Auto Refresh") and preserve historical run selection across pages
  const [selectedRunOption, setSelectedRunOptionState] = useState("latest");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const isMountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const activeRequestIdRef = useRef(0);
  const hasDataRef = useRef(false);
  const selectedRunRef = useRef(selectedRunOption);

  const fetchSimulation = useCallback(
    async ({ runId, isBackground = false, forceAbortPrevious = false }) => {
      if (!forceAbortPrevious && inFlightRef.current) {
        return;
      }

      if (forceAbortPrevious && abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      inFlightRef.current = true;
      const requestId = ++activeRequestIdRef.current;

      if (!hasDataRef.current && !isBackground) {
        setLoading(true);
      } else {
        setIsRefreshing(true);
      }

      try {
        const result = await quadguardApi.getInsights(runId, controller.signal);
        if (!isMountedRef.current || requestId !== activeRequestIdRef.current) {
          return;
        }

        setData(result);
        hasDataRef.current = true;
        setError("");
        setLastUpdated(new Date());
      } catch (err) {
        if (
          !isMountedRef.current ||
          requestId !== activeRequestIdRef.current ||
          axios.isCancel(err) ||
          err?.name === "CanceledError"
        ) {
          return;
        }

        const message =
          err?.response?.data?.message ||
          err?.message ||
          "Unable to reach AWS insights backend.";
        setError(message);
      } finally {
        if (requestId === activeRequestIdRef.current) {
          inFlightRef.current = false;
          if (isMountedRef.current) {
            setLoading(false);
            setIsRefreshing(false);
          }
        }
      }
    },
    []
  );

  useEffect(() => {
    isMountedRef.current = true;
    selectedRunRef.current = selectedRunOption;

    fetchSimulation({
      runId: selectedRunOption,
      isBackground: hasDataRef.current,
      forceAbortPrevious: true,
    });

    const intervalId = setInterval(() => {
      fetchSimulation({
        runId: selectedRunRef.current,
        isBackground: true,
        forceAbortPrevious: false,
      });
    }, 5000);

    return () => {
      isMountedRef.current = false;
      clearInterval(intervalId);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      inFlightRef.current = false;
    };
  }, [selectedRunOption, fetchSimulation]);

  const setSelectedRunOption = useCallback((nextRunId) => {
    const normalized = String(nextRunId || "latest").trim() || "latest";
    selectedRunRef.current = normalized;
    setSelectedRunOptionState(normalized);
  }, []);

  const refresh = useCallback(() => {
    fetchSimulation({
      runId: selectedRunRef.current,
      isBackground: hasDataRef.current,
      forceAbortPrevious: false,
    });
  }, [fetchSimulation]);

  const value = {
    selectedRunOption,
    setSelectedRunOption,
    data,
    loading,
    isRefreshing,
    error,
    isStale: Boolean(error && data !== null),
    lastUpdated,
    refresh,
  };

  return (
    <SimulationContext.Provider value={value}>
      {children}
    </SimulationContext.Provider>
  );
}
