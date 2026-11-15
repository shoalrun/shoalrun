import type { PublicationCoordinate } from './publication-identity.js';

/** Language-independent documentation discovery bundle, separate from app exports. */
export type DiscoveryFile = { bytes: number; digest: string; mediaType: string };
export type DiscoveryMarkdown = DiscoveryFile & { path: string };
export type DiscoverySection = { id: string; title: string; markdownUrl: string; markdown: DiscoveryMarkdown; parentDigest: string; standalone: boolean };
export type DiscoveryDocument = { id: string; title: string; summary: string; url: string; markdownUrl: string; markdown: DiscoveryMarkdown; sections: DiscoverySection[] };
export type DiscoveryManifest = {
  schemaVersion: 1;
  kind: 'shoalrun-discovery';
  publication: PublicationCoordinate;
  revision: string;
  documents: DiscoveryDocument[];
  files: Record<string, DiscoveryFile>;
  search: { format: 'shoalrun-search-documents-v1'; path: string };
  capabilities: { contextualSections: true; search: 'portable-lexical-v1' };
  native?: { format: 'shoalrun-node-index-v1'; documents: string; searchIndex: string; searchTerms?: string };
};
