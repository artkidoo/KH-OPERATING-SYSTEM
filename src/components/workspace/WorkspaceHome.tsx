import React from "react";
import { ShellSection } from "./WorkspaceShell";
import { ArtistHome } from "./ArtistHome";

export function WorkspaceHome({
  onNav,
  onNotify,
}: {
  onNav: (t: ShellSection) => void;
  onOpenProject: (id: string) => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  return (
    <ArtistHome
      onNotify={onNotify}
      onNavigateSection={(sec) => onNav(sec as ShellSection)}
    />
  );
}
