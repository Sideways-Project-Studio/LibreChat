import { memo } from 'react';
import * as Menu from '@ariakit/react/menu';
import { Settings2 } from 'lucide-react';
import { Switch, TooltipAnchor } from '@librechat/client';
import { useLocalize } from '~/hooks';
import useSidebarMenuToggles from '~/hooks/Nav/useSidebarMenuToggles';
import { isSidebarMenuHidden } from '~/hooks/Nav/sidebarMenus';

function SidebarSettingsMenu() {
  const localize = useLocalize();
  const { availableToggles, hiddenMenus, handleToggleChange } = useSidebarMenuToggles();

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
        {availableToggles.length > 0 ? (
          <div className="max-h-[60vh] overflow-y-auto py-1">
            {availableToggles.map((toggle) => {
              const labelId = `sidebar-hide-${toggle.id}-label`;
              return (
                <div
                  key={toggle.id}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <span id={labelId} className="text-sm">
                    {localize(toggle.labelKey)}
                  </span>
                  <Switch
                    checked={isSidebarMenuHidden(hiddenMenus, toggle.id)}
                    onCheckedChange={(checked) => handleToggleChange(toggle.id, checked)}
                    aria-labelledby={labelId}
                    data-testid={`sidebar-hide-${toggle.id}-toggle`}
                  />
                </div>
              );
            })}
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
