"use client";

import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { useSearch } from "./useSearch";
import { highlightText, getFieldLabel } from "./utils";
import { SearchResult } from "./types";

interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  year: number | null;
  onNavigate?: (result: SearchResult) => void;
}

export const SearchDialog = ({
  open,
  onOpenChange,
  searchQuery,
  setSearchQuery,
  year,
  onNavigate,
}: SearchDialogProps) => {
  const searchResults = useSearch(searchQuery, year);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Search..."
        value={searchQuery}
        onValueChange={setSearchQuery}
      />
      <CommandList>
        {searchResults.length === 0 && searchQuery.length >= 3 && (
          <CommandEmpty>No results found.</CommandEmpty>
        )}
        {searchQuery && searchQuery.length < 3 && (
          <CommandEmpty>Type at least 3 characters to search...</CommandEmpty>
        )}
        {!searchQuery && <CommandEmpty>Start typing to search...</CommandEmpty>}
        {searchResults.length > 0 && (
          <CommandGroup
            heading={`${searchResults.length} result${searchResults.length > 1 ? "s" : ""}`}
          >
            {searchResults.map((result, index) => (
              <CommandItem
                key={index}
                className="flex flex-col items-start py-3 bg-white"
                onSelect={() => {
                  if (onNavigate) {
                    onNavigate(result);
                  }
                  onOpenChange(false);
                }}
              >
                <div className="w-full">
                  <div className="font-medium text-sm mb-1">
                    {result.type !== "rootType" && (
                      <span className="text-zinc-600">
                        {getFieldLabel(result.fieldType)}:{" "}
                      </span>
                    )}
                    {highlightText(result.text, searchQuery)}
                  </div>
                  <div className="text-xs text-zinc-500 flex gap-1">
                    {result.type === "rootType" && null}
                    {result.type === "area" && result.hierarchy.form && (
                      <span>{result.hierarchy.form}</span>
                    )}
                    {result.type === "section" && (
                      <span>
                        {[result.hierarchy.form, result.hierarchy.area]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                    )}
                    {result.type === "data" && (
                      <span>
                        {[
                          result.hierarchy.form,
                          result.hierarchy.area,
                          result.hierarchy.section,
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                    )}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
};
