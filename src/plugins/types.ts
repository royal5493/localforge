import type { ComponentType } from 'react';

export type PluginCategory =
  | 'graphics'
  | 'security'
  | 'utilities'
  | 'developer';

export type PluginIconName =
  | 'sparkles'
  | 'shield'
  | 'qrcode'
  | 'code'
  | 'wrench'
  | 'file';

export interface PluginOutputArtifact {
  name: string;
  blob: Blob;
  mime: string;
  summary?: string;
}

export interface PluginRunOutput {
  summary: string;
  textOutput?: string;
  metrics?: Record<string, string | number>;
  artifacts?: PluginOutputArtifact[];
}

export interface PluginComponentProps {
  initialFiles?: File[];
  onClearInitialFiles?: () => void;
}

/**
 * LocalForge Open Plugin SDK Interface.
 *
 * A plugin can either:
 * 1. Provide a headless `run(files, options)` function (LocalForge renders a generic runner UI), OR
 * 2. Provide a custom React `Component` for rich interactive previews (or both!).
 */
export interface LocalForgePlugin {
  /** Unique kebab-case identifier (e.g. "svg-optimizer") */
  id: string;
  /** Human-readable plugin title */
  name: string;
  /** Short 1-2 sentence description shown in the Plugin Studio catalog */
  description: string;
  /** Category badge for filtering in Plugin Studio */
  category: PluginCategory;
  /** Icon key rendered by Plugin Studio */
  icon: PluginIconName;
  /** Optional semantic version string */
  version?: string;
  /** Optional author attribution */
  author?: string;
  /** Accepted file extensions (e.g. ['.svg'], ['*'] for any file, or [] for generators) */
  acceptedExtensions: string[];
  /** Optional headless execution function for automated / simple plugins */
  run?: (
    files: File[],
    options?: Record<string, unknown>
  ) => Promise<PluginRunOutput>;
  /** Optional rich interactive React workspace component */
  Component?: ComponentType<PluginComponentProps>;
}
