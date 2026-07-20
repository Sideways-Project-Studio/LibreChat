import { memo } from 'react';
import * as Menu from '@ariakit/react/menu';
import { Settings2 } from 'lucide-react';
import { Switch, TooltipAnchor } from '@librechat/client';
import { useLocalize } from '~/hooks';
import useSidebarMenuToggles from '~/hooks/Nav/useSidebarMenuToggles';
import { isSidebarMenuHidden, SIDEBAR_MENU_IDS } from '~/hooks/Nav/sidebarMenus';

function SidebarSettingsMenu() {
  const localize = useLocalize();
  const {
    availableToggles,
    hiddenMenus,
    advancedFeatures,
    handleAdvancedFeaturesChange,
    handleToggleChange,
  } = useSidebarMenuToggles();

  const analyticsToggle = availableToggles.find(
    (toggle) => toggle.id === SIDEBAR_MENU_IDS.analytics,
  );
  const advancedToggles = availableToggles.filter(
    (toggle) => toggle.id !== SIDEBAR_MENU_IDS.analytics,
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
        <div className="max-h-[60vh] overflow-y-auto py-1">
          {analyticsToggle && (
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <span id="sidebar-show-analytics-label" className="text-sm">
                {localize(analyticsToggle.labelKey)}
              </span>
              <Switch
                checked={!isSidebarMenuHidden(hiddenMenus, analyticsToggle.id, true)}
                onCheckedChange={(checked) => handleToggleChange(analyticsToggle.id, !checked)}
                aria-labelledby="sidebar-show-analytics-label"
                data-testid="sidebar-show-analytics-toggle"
              />
            </div>
          )}

          <div
            className={`flex items-center justify-between gap-3 px-3 py-2${
              analyticsToggle ? ' border-t border-border-light' : ''
            }`}
          >
            <span id="sidebar-advanced-features-label" className="text-sm font-medium">
              {localize('com_nav_sidebar_advanced_features')}
            </span>
            <Switch
              checked={advancedFeatures}
              onCheckedChange={handleAdvancedFeaturesChange}
              aria-labelledby="sidebar-advanced-features-label"
              data-testid="sidebar-advanced-features-toggle"
            />
          </div>

          {advancedFeatures && advancedToggles.length > 0 && (
            <div className="border-t border-border-light">
              {advancedToggles.map((toggle) => {
                const labelId = `sidebar-show-${toggle.id}-label`;
                return (
                  <div
                    key={toggle.id}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <span id={labelId} className="text-sm">
                      {localize(toggle.labelKey)}
                    </span>
                    <Switch
                      checked={!isSidebarMenuHidden(hiddenMenus, toggle.id, true)}
                      onCheckedChange={(checked) => handleToggleChange(toggle.id, !checked)}
                      aria-labelledby={labelId}
                      data-testid={`sidebar-show-${toggle.id}-toggle`}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Menu.Menu>
    </Menu.MenuProvider>
  );
}

export default memo(SidebarSettingsMenu);
