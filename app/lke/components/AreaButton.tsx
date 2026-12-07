"use client";

interface AreaButtonProps {
  areaId: string;
  areaKode: number;
  areaName: string;
  year: number;
  isSelected: boolean;
  onClick: () => void;
}

export function AreaButton({ areaKode, areaName, isSelected, onClick }: AreaButtonProps) {
  return (
    <button
      onClick={onClick}
      aria-pressed={isSelected}
      className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-5 py-2.5 text-sm font-medium transition-colors ${
        isSelected
          ? "bg-primary text-primary-foreground shadow-sm"
          : "border border-input bg-surface text-foreground hover:border-primary hover:text-primary"
      }`}
    >
      <span className="font-mono text-xs opacity-80">{areaKode}</span>
      {areaName}
    </button>
  );
}
