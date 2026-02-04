"use client";

import { useState, useCallback } from "react";

export type StatusType = "success" | "error";

export interface Status {
  type: StatusType;
  message: string;
}

export function useStatus(timeout = 5000) {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(false);

  const showStatus = useCallback((type: StatusType, message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), timeout);
  }, [timeout]);

  const clearStatus = useCallback(() => {
    setStatus(null);
  }, []);

  const withLoading = useCallback(async <T>(fn: () => Promise<T>): Promise<T | null> => {
    setLoading(true);
    try {
      return await fn();
    } catch (error: unknown) {
      showStatus("error", error instanceof Error ? error.message : String(error));
      return null;
    } finally {
      setLoading(false);
    }
  }, [showStatus]);

  return {
    status,
    loading,
    showStatus,
    clearStatus,
    setLoading,
    withLoading,
  };
}
