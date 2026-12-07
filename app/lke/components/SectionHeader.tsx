"use client";

interface SectionHeaderProps {
  sectionId: string;
  sectionKode: string;
  sectionName: string;
  score: number;
  year: number;
}

export function SectionHeader({ sectionKode, sectionName, score }: SectionHeaderProps) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h3 className="text-lg font-semibold text-foreground">
        <span className="mr-2 font-mono text-sm text-primary">{sectionKode}</span>
        {sectionName}
      </h3>
      {score > 0 && (
        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-900">
          Score: {score}
        </span>
      )}
    </div>
  );
}
