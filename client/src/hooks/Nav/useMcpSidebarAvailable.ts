import { Permissions, PermissionTypes } from 'librechat-data-provider';
import { useHasAccess, useMCPServerManager } from '~/hooks';

export default function useMcpSidebarAvailable() {
  const hasAccessToUseMCPSettings = useHasAccess({
    permissionType: PermissionTypes.MCP_SERVERS,
    permission: Permissions.USE,
  });
  const hasAccessToCreateMCP = useHasAccess({
    permissionType: PermissionTypes.MCP_SERVERS,
    permission: Permissions.CREATE,
  });
  const { availableMCPServers } = useMCPServerManager();

  return (
    (hasAccessToUseMCPSettings && !!availableMCPServers?.length) || hasAccessToCreateMCP
  );
}
