import { EModelEndpoint } from 'librechat-data-provider';
import type { TranslationKeys } from '~/hooks/useLocalize';

export const SIDEBAR_MENU_IDS = {
  agentBuilder: EModelEndpoint.agents,
  skills: 'skills',
  prompts: 'prompts',
  memories: 'memories',
  bookmarks: 'bookmarks',
  files: 'files',
  parameters: 'parameters',
  mcp: 'mcp-builder',
  analytics: 'analytics',
} as const;

export type SidebarMenuId = (typeof SIDEBAR_MENU_IDS)[keyof typeof SIDEBAR_MENU_IDS];

export type SidebarHiddenMenus = Partial<Record<SidebarMenuId, boolean>>;

export type SidebarMenuToggleConfig = {
  id: SidebarMenuId;
  labelKey: TranslationKeys;
  available: boolean;
};

export function isSidebarMenuHidden(
  hiddenMenus: SidebarHiddenMenus,
  id: SidebarMenuId,
): boolean {
  return hiddenMenus[id] === true;
}
