"use client";

import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
// import { useImpersonation } from "@/app/v2/hooks/use-impersonation";

export function ImpersonationBanner() {
  // const { isImpersonated, stopImpersonation, getImpersonationWarning } =
  //   useImpersonation();
  const isImpersonated = false;
  const stopImpersonation = () => {};
  const getImpersonationWarning = (): {
    user: string;
    original: string;
    title?: string;
    message?: string;
  } => ({ user: "", original: "" });

  if (!isImpersonated) {
    return null;
  }

  const warning = getImpersonationWarning();

  return (
    <div className="fixed bottom-4 right-4 z-[100] max-w-sm">
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg shadow-lg px-4 py-3">
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-600 flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-yellow-800 truncate">
              {warning?.title ?? "Impersonating"}
            </p>
            <p className="text-xs text-yellow-700 truncate">
              {warning?.message ?? `${warning.user} (was ${warning.original})`}
            </p>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={stopImpersonation}
            className="text-yellow-700 hover:text-yellow-800 hover:bg-yellow-100 p-1 h-6 w-6 flex-shrink-0"
          >
            <X className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}
