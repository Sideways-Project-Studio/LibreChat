import { EModelEndpoint } from 'librechat-data-provider';
import type { TranslationKeys } from '~/hooks/useLocalize';

export const SIDEBAR_MENU_IDS = {
  agentBuilder: EModelEndpoint.agents,
  skills: 'skills',
  prompts: 'prompts',
  memories: 'memories',
  bookmarks: 'bookmarks',
  projects: 'projects',
  files: 'files',
  parameters: 'parameters',
  mcp: 'mcp-builder',
  analytics: 'analytics',
  spotify: 'spotify',
} as const;

export type SidebarMenuId = (typeof SIDEBAR_MENU_IDS)[keyof typeof SIDEBAR_MENU_IDS];

/** Sidebar menus gated behind the Advanced features switch */
export const ADVANCED_SIDEBAR_MENU_IDS: ReadonlySet<SidebarMenuId> = new Set([
  SIDEBAR_MENU_IDS.agentBuilder,
  SIDEBAR_MENU_IDS.skills,
  SIDEBAR_MENU_IDS.prompts,
  SIDEBAR_MENU_IDS.memories,
  SIDEBAR_MENU_IDS.bookmarks,
  SIDEBAR_MENU_IDS.projects,
  SIDEBAR_MENU_IDS.files,
  SIDEBAR_MENU_IDS.mcp,
]);

/** Menus that stay off until the user explicitly enables them */
export const DEFAULT_HIDDEN_SIDEBAR_MENU_IDS: ReadonlySet<SidebarMenuId> = new Set([
  SIDEBAR_MENU_IDS.projects,
]);

export type SidebarHiddenMenus = Partial<Record<SidebarMenuId, boolean>>;

export type SidebarMenuToggleConfig = {
  id: SidebarMenuId;
  labelKey: TranslationKeys;
  available: boolean;
};

export function isSidebarMenuHidden(
  hiddenMenus: SidebarHiddenMenus,
  id: SidebarMenuId,
  advancedFeatures = false,
): boolean {
  if (!advancedFeatures && ADVANCED_SIDEBAR_MENU_IDS.has(id)) {
    return true;
  }
  if (hiddenMenus[id] === true) {
    return true;
  }
  if (hiddenMenus[id] === false) {
    return false;
  }
  return DEFAULT_HIDDEN_SIDEBAR_MENU_IDS.has(id);
}
