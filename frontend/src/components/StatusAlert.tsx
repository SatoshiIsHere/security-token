"use client";

import { Status } from "@/hooks/useStatus";
import { CheckCircle2, XCircle, X } from "lucide-react";

interface StatusAlertProps {
  status: Status | null;
  onClose?: () => void;
}

export function StatusAlert({ status, onClose }: StatusAlertProps) {
  if (!status) return null;

  const isSuccess = status.type === "success";

  return (
    <div
      className={`
        flex items-start gap-3 p-4 rounded-xl border backdrop-blur-md shadow-lg
        animate-in slide-in-from-top-2 duration-300
        ${
          isSuccess
            ? "bg-emerald-50/80 border-emerald-200/60 text-emerald-700"
            : "bg-red-50/80 border-red-200/60 text-red-700"
        }
      `}
    >
      <div className={`p-1 rounded-lg ${isSuccess ? "bg-emerald-100" : "bg-red-100"}`}>
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
        ) : (
          <XCircle className="w-4 h-4 flex-shrink-0" />
        )}
      </div>
      <p className="flex-1 text-sm font-medium">{status.message}</p>
      {onClose && (
        <button
          onClick={onClose}
          className={`p-1.5 rounded-lg transition-colors ${
            isSuccess ? "hover:bg-emerald-100" : "hover:bg-red-100"
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
