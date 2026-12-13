// ============================================================
// KEEDOHUB DOMAIN MODEL (Phase 1 Artist-Only Foundation)
// USER → ARTIST WORKSPACE → PROJECT → CREATIVE REQUEST / OUTPUT
//        → ASSETS / DOCUMENTS / DELIVERABLES
// ============================================================

export type WorkspaceIdentity = 'artist';

export interface WorkspaceModel {
  id: string;
  ownerId: string;
  name: string;
  identity: WorkspaceIdentity;
  bio?: string;
  genreOrNiche?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectModel {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  status: 'planning' | 'in-progress' | 'review' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  /** Logical sections inside a project, e.g. Release Information / Artwork / Photos / EPK / Downloads */
  sections: string[];
  campaignMigratedFromId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreativeOutputRef {
  id: string;
  workspaceId: string;
  projectId?: string;
  requestId?: string;
  kind: 'asset' | 'document' | 'deliverable';
  title: string;
}

export function isArtistWorkspace(identity: string | undefined | null): boolean {
  return identity === 'artist';
}

export function isBrandWorkspace(identity: string | undefined | null): boolean {
  return identity === 'brand';
}

/** Default project sections for Artist workspaces. */
export function defaultProjectSections(_identity: string = 'artist'): string[] {
  return [
    'Release Information',
    'Artwork',
    'Photos',
    'Social Assets',
    'Motion',
    'Press',
    'EPK',
    'Copy',
    'Downloads',
  ];
}

/** Customer-facing workspace nav for Artist workspaces. */
export function workspaceNav(_identity: string = 'artist'): string[] {
  return ['home', 'projects', 'music', 'content', 'library', 'requests', 'membership', 'profile'];
}
