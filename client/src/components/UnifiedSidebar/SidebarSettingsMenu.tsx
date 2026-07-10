import { memo, useCallback } from 'react';
import * as Menu from '@ariakit/react/menu';
import { Settings2 } from 'lucide-react';
import { useRecoilState } from 'recoil';
import { Switch, TooltipAnchor } from '@librechat/client';
import { useLocalize } from '~/hooks';
import useMcpSidebarAvailable from '~/hooks/Nav/useMcpSidebarAvailable';
import { useActivePanel, DEFAULT_PANEL } from '~/Providers';
import store from '~/store';

function SidebarSettingsMenu() {
  const localize = useLocalize();
  const mcpSidebarAvailable = useMcpSidebarAvailable();
  const [hideMcpMenu, setHideMcpMenu] = useRecoilState(store.hideMcpSidebarMenu);
  const { active, setActive } = useActivePanel();

  const handleHideMcpChange = useCallback(
    (checked: boolean) => {
      setHideMcpMenu(checked);
      if (checked && active === 'mcp-builder') {
        setActive(DEFAULT_PANEL);
      }
    },
    [active, setActive, setHideMcpMenu],
  );

  return (
    <Menu.MenuProvider placement="right-end">
      <TooltipAnchor
        side="right"
        description={localize('com_nav_sidebar_settings')}
        render={
          <Menu.MenuButton
            aria-label={localize('com_nav_sidebar_settings')}
            data-testid="sidebar-settings-button"
            className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-surface-hover aria-[expanded=true]:bg-surface-active-alt"
          >
            <Settings2 className="h-5 w-5 text-text-secondary" aria-hidden="true" />
          </Menu.MenuButton>
        }
      />
      <Menu.Menu
        portal
        className="account-settings-popover popover-ui popover-from-left z-[125] w-[244px] rounded-lg"
        style={{ transformOrigin: 'left bottom', translate: '4px 0' }}
      >
        {mcpSidebarAvailable ? (
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <span id="sidebar-hide-mcp-label" className="text-sm">
              {localize('com_nav_sidebar_hide_mcp')}
            </span>
            <Switch
              checked={hideMcpMenu}
              onCheckedChange={handleHideMcpChange}
              aria-labelledby="sidebar-hide-mcp-label"
              data-testid="sidebar-hide-mcp-toggle"
            />
          </div>
        ) : (
          <div className="px-3 py-2 text-sm text-text-secondary">
            {localize('com_nav_sidebar_no_options')}
          </div>
        )}
      </Menu.Menu>
    </Menu.MenuProvider>
  );
}

export default memo(SidebarSettingsMenu);
