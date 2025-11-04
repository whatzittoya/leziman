import React from "react";
import clsx from "clsx";

export interface GradientButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  children: React.ReactNode;
}

/**
 * Usage:
 * <GradientButton>
 *   <Download size={16} className="mr-1" />
 *   <span>Unduh Laporan</span>
 * </GradientButton>
 *
 * <GradientButton className="w-full text-lg">Submit</GradientButton>
 */
export function GradientButton({
  className,
  children,
  ...props
}: GradientButtonProps) {
  return (
    <button
      className={clsx(
        "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white px-4 py-2.5 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2 shadow-md hover:shadow-lg",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
