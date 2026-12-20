// PHASE 2 — Artist demo seeding with realistic data (real API writes).
import { api } from "../services/api";

function gradientArtwork(title: string): string {
  const c = document.createElement("canvas");
  c.width = 600; c.height = 600;
  const x = c.getContext("2d");
  if (!x) return "";
  const g = x.createLinearGradient(0, 0, 600, 600);
  g.addColorStop(0, "#17171c"); g.addColorStop(0.55, "#3d0f16"); g.addColorStop(1, "#E11D2E");
  x.fillStyle = g; x.fillRect(0, 0, 600, 600);
  x.fillStyle = "#ffffff"; x.font = "bold 72px system-ui, sans-serif";
  x.textAlign = "center"; x.fillText(title, 300, 300);
  x.font = "28px system-ui, sans-serif"; x.fillStyle = "#f5c9ce";
  x.fillText("KEEDOHUB • DEMO", 300, 350);
  return c.toDataURL("image/png");
}

function minimalWavDataUrl(): string {
  const bytes = new Uint8Array(48);
  const view = new DataView(bytes.buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) bytes[offset + i] = str.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 40, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 44100, true);
  view.setUint32(28, 88200, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, 4, true);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

export async function seedArtistDemo(wsId: string): Promise<string> {
  const proj = await api.projects.create(wsId, {
    title: "LIGHT", description: "Debut single campaign — release, artwork, social, press.",
    category: "Release", status: "in-progress", priority: "high",
    sections: ["Release Information", "Artwork", "Photos", "Social Assets", "Motion", "Press", "Copy", "Downloads"],
  } as never);
  const pid = (proj.project as { id: string }).id;
  const art = gradientArtwork("LIGHT") || "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const audio = minimalWavDataUrl();
  await api.releases.create(wsId, {
    title: "LIGHT", artistName: "KAYDO", genre: "Afro-Fusion",
    releaseType: "single", releaseDate: "2026-10-24", status: "ready", projectId: pid,
    coverUrl: art, audioUrl: audio, requireCoreAssets: true,
  } as never);
  await api.assets.create(wsId, {
    name: "LIGHT — master artwork", category: "cover", url: art,
    size: art.length, mimeType: "image/png", dimensions: "600x600",
    projectId: pid, tags: ["demo", "artwork", "favorite"],
    metadata: { favorite: true, demo: true },
  } as never);
  await api.creativeRequests.create(wsId, {
    title: "Social package for LIGHT", requestType: "content", serviceName: "content",
    briefDetails: "Demo request: 6-piece social rollout for the LIGHT release.",
    description: "Demo request: 6-piece social rollout for the LIGHT release.",
    projectId: pid, lifecycleStatus: "IN_PRODUCTION",
  } as never);
  return pid;
}
