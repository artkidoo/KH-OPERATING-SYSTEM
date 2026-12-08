import React from "react";
import { DocumentsHub } from "../workspace/DocumentsHub";

export const BusinessDocumentsStudio: React.FC<{
  onNotify?: (message: string, type?: "success" | "info" | "error") => void;
}> = ({ onNotify }) => {
  return (
    <DocumentsHub
      onNotify={onNotify || (() => undefined)}
    />
  );
};
