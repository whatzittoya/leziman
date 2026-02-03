"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { FolderOpen } from "lucide-react";
import { isDemoMode, DEMO_FILE_PAGE } from "@/lib/demo";

interface SectionHeaderProps {
  sectionId: string;
  sectionKode: string;
  sectionName: string;
  score: number;
  year: number;
}

export function SectionHeader({
  sectionId,
  sectionKode,
  sectionName,
  score,
  year,
}: SectionHeaderProps) {
  const folder = useQuery(
    api.lke.getFolderBySection,
    year ? { sectionId: sectionId as Id<"sections">, year } : "skip"
  );

  return (
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-semibold text-black">
          {sectionKode} - {sectionName} isdemo:{" "}
          {isDemoMode() ? "true" : "false"}
        </h3>
        {(folder?.webViewLink || isDemoMode()) && (
          <a
            href={isDemoMode() ? DEMO_FILE_PAGE : (folder?.webViewLink ?? "#")}
            target={isDemoMode() ? "_self" : "_blank"}
            rel="noopener noreferrer"
            className="text-blue-600 hover:text-blue-800"
          >
            <FolderOpen className="w-4 h-4" />
          </a>
        )}
      </div>
      <div className="flex items-center gap-4">
        <span className="bg-green-100 text-green-800 px-3 py-1 rounded">
          Bobot: {score}
        </span>
        <span className="text-sm text-zinc-600">Nilai: {score}</span>
      </div>
    </div>
  );
}
