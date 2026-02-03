"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { FolderOpen } from "lucide-react";
import { isDemoMode, DEMO_FILE_PAGE } from "@/lib/demo";

interface AreaButtonProps {
  areaId: string;
  areaKode: number;
  areaName: string;
  year: number;
  isSelected: boolean;
  onClick: () => void;
}

export function AreaButton({
  areaId,
  areaKode,
  areaName,
  year,
  isSelected,
  onClick,
}: AreaButtonProps) {
  const folder = useQuery(
    api.lke.getFolderByArea,
    year ? { areaId: areaId as Id<"areas">, year } : "skip"
  );

  return (
    <button
      onClick={onClick}
      className={`px-6 py-3 rounded text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
        isSelected
          ? "bg-blue-600 text-white shadow-md"
          : "bg-white text-zinc-700 hover:bg-blue-50 hover:text-blue-600 border border-zinc-300"
      }`}
    >
      {areaKode} - {areaName}
      {(folder?.webViewLink || isDemoMode()) && (
        <a
          href={isDemoMode() ? DEMO_FILE_PAGE : (folder?.webViewLink ?? "#")}
          target={isDemoMode() ? "_self" : "_blank"}
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={isSelected ? "text-white" : "text-zinc-700"}
        >
          <FolderOpen className="w-4 h-4" />
        </a>
      )}
    </button>
  );
}
