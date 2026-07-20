import { useMemo, useCallback } from 'react';
import { useRecoilState, useRecoilValue } from 'recoil';
import {
  Permissions,
  EModelEndpoint,
  PermissionTypes,
  getConfigDefaults,
  getEndpointField,
  isParamEndpoint,
  isAgentsEndpoint,
} from 'librechat-data-provider';
import { useUserKeyQuery } from 'librechat-data-provider/react-query';
import type { TEndpointsConfig } from 'librechat-data-provider';
import {
  useAgentCapabilities,
  useGetAgentsConfig,
  useHasAccess,
} from '~/hooks';
import useMcpSidebarAvailable from '~/hooks/Nav/useMcpSidebarAvailable';
import {
  SIDEBAR_MENU_IDS,
  ADVANCED_SIDEBAR_MENU_IDS,
  type SidebarMenuId,
  type SidebarMenuToggleConfig,
} from '~/hooks/Nav/sidebarMenus';
import { useGetEndpointsQuery, useGetStartupConfig } from '~/data-provider';
import { useActivePanel, DEFAULT_PANEL } from '~/Providers';
import store from '~/store';

const defaultInterface = getConfigDefaults().interface;

export default function useSidebarMenuToggles() {
  const conversation = useRecoilValue(store.conversationByIndex(0));
  const endpoint = conversation?.endpoint;
  const { data: startupConfig } = useGetStartupConfig();
  const { data: endpointsConfig = {} as TEndpointsConfig } = useGetEndpointsQuery();
  const [hiddenMenus, setHiddenMenus] = useRecoilState(store.sidebarHiddenMenus);
  const [advancedFeatures, setAdvancedFeatures] = useRecoilState(store.sidebarAdvancedFeatures);
  const { active, setActive } = useActivePanel();

  const interfaceConfig = useMemo(
    () => startupConfig?.interface ?? defaultInterface,
    [startupConfig],
  );

  const endpointType = useMemo(
    () => getEndpointField(endpointsConfig, endpoint, 'type'),
    [endpoint, endpointsConfig],
  );

  const userProvidesKey = useMemo(
    () => !!(endpointsConfig?.[endpoint ?? '']?.userProvide ?? false),
    [endpointsConfig, endpoint],
  );

  const { data: keyExpiry = { expiresAt: undefined } } = useUserKeyQuery(endpoint ?? '');

  const keyProvided = useMemo(
    () => (userProvidesKey ? !!(keyExpiry.expiresAt ?? '') : true),
    [keyExpiry.expiresAt, userProvidesKey],
  );

  const hasAccessToPrompts = useHasAccess({
    permissionType: PermissionTypes.PROMPTS,
    permission: Permissions.USE,
  });
  const hasAccessToSkills = useHasAccess({
    permissionType: PermissionTypes.SKILLS,
    permission: Permissions.USE,
  });
  const hasAccessToBookmarks = useHasAccess({
    permissionType: PermissionTypes.BOOKMARKS,
    permission: Permissions.USE,
  });
  const hasAccessToMemories = useHasAccess({
    permissionType: PermissionTypes.MEMORIES,
    permission: Permissions.USE,
  });
  const hasAccessToReadMemories = useHasAccess({
    permissionType: PermissionTypes.MEMORIES,
    permission: Permissions.READ,
  });
  const hasAccessToAgents = useHasAccess({
    permissionType: PermissionTypes.AGENTS,
    permission: Permissions.USE,
  });
  const hasAccessToCreateAgents = useHasAccess({
    permissionType: PermissionTypes.AGENTS,
    permission: Permissions.CREATE,
  });

  const mcpSidebarAvailable = useMcpSidebarAvailable();
  const { agentsConfig } = useGetAgentsConfig({ endpointsConfig });
  const { skillsEnabled } = useAgentCapabilities(agentsConfig?.capabilities);

  const toggles = useMemo<SidebarMenuToggleConfig[]>(() => {
    const agentBuilderAvailable =
      !!endpointsConfig?.[EModelEndpoint.agents] &&
      hasAccessToAgents &&
      hasAccessToCreateAgents &&
      endpointsConfig[EModelEndpoint.agents].disableBuilder !== true;

    const skillsAvailable = hasAccessToSkills && skillsEnabled;
    const memoriesAvailable = hasAccessToMemories && hasAccessToReadMemories;
    const parametersAvailable =
      interfaceConfig.parameters === true &&
      isParamEndpoint(endpoint ?? '', endpointType ?? '') === true &&
      !isAgentsEndpoint(endpoint) &&
      keyProvided;

    return [
      {
        id: SIDEBAR_MENU_IDS.agentBuilder,
        labelKey: 'com_nav_sidebar_show_agent_builder',
        available: agentBuilderAvailable,
      },
      {
        id: SIDEBAR_MENU_IDS.skills,
        labelKey: 'com_nav_sidebar_show_skills',
        available: skillsAvailable,
      },
      {
        id: SIDEBAR_MENU_IDS.prompts,
        labelKey: 'com_nav_sidebar_show_prompts',
        available: hasAccessToPrompts,
      },
      {
        id: SIDEBAR_MENU_IDS.memories,
        labelKey: 'com_nav_sidebar_show_memories',
        available: memoriesAvailable,
      },
      {
        id: SIDEBAR_MENU_IDS.bookmarks,
        labelKey: 'com_nav_sidebar_show_bookmarks',
        available: hasAccessToBookmarks,
      },
      {
        id: SIDEBAR_MENU_IDS.files,
        labelKey: 'com_nav_sidebar_show_files',
        available: true,
      },
      {
        id: SIDEBAR_MENU_IDS.parameters,
        labelKey: 'com_nav_sidebar_show_parameters',
        available: parametersAvailable,
      },
      {
        id: SIDEBAR_MENU_IDS.mcp,
        labelKey: 'com_nav_sidebar_show_mcp',
        available: mcpSidebarAvailable,
      },
      {
        id: SIDEBAR_MENU_IDS.analytics,
        labelKey: 'com_nav_sidebar_show_analytics',
        available: true,
      },
    ];
  }, [
    endpointsConfig,
    hasAccessToAgents,
    hasAccessToCreateAgents,
    hasAccessToSkills,
    skillsEnabled,
    hasAccessToPrompts,
    hasAccessToMemories,
    hasAccessToReadMemories,
    hasAccessToBookmarks,
    interfaceConfig.parameters,
    endpoint,
    endpointType,
    keyProvided,
    mcpSidebarAvailable,
  ]);

  const availableToggles = useMemo(
    () => toggles.filter((toggle) => toggle.available),
    [toggles],
  );

  const handleAdvancedFeaturesChange = useCallback(
    (enabled: boolean) => {
      setAdvancedFeatures(enabled);
      if (
        !enabled &&
        active &&
        ADVANCED_SIDEBAR_MENU_IDS.has(active as SidebarMenuId)
      ) {
        setActive(DEFAULT_PANEL);
      }
    },
    [active, setActive, setAdvancedFeatures],
  );

  const handleToggleChange = useCallback(
    (id: SidebarMenuToggleConfig['id'], checked: boolean) => {
      setHiddenMenus((current) => ({ ...current, [id]: checked }));
      if (checked && active === id) {
        setActive(DEFAULT_PANEL);
      }
    },
    [active, setActive, setHiddenMenus],
  );

  return {
    availableToggles,
    hiddenMenus,
    advancedFeatures,
    handleAdvancedFeaturesChange,
    handleToggleChange,
  };
}
