import React from "react";
import { SearchResult } from "./types";

export const highlightText = (text: string, query: string) => {
  if (!query) return text;
  const regex = new RegExp(`(${query})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, index) =>
    regex.test(part) ? (
      <strong key={index} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  );
};

export const getFieldLabel = (fieldType: SearchResult["fieldType"]) => {
  return fieldType.charAt(0).toUpperCase() + fieldType.slice(1);
};
