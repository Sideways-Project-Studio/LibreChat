import { IThemeRGB } from '../types';

/**
 * Dark theme — lime accent on near-black green surfaces
 */
export const darkTheme: IThemeRGB = {
  // Text colors
  'rgb-text-primary': '231 242 231', // #e7f2e7 (onSurface)
  'rgb-text-secondary': '138 155 136', // #8a9b88 (secondary/muted)
  'rgb-text-secondary-alt': '138 155 136', // #8a9b88
  'rgb-text-tertiary': '138 155 136', // #8a9b88
  'rgb-text-warning': '245 158 11', // #f59e0b (amber-500)

  // Ring colors
  'rgb-ring-primary': '183 255 0', // #b7ff00 (outline/primary)

  // Header colors
  'rgb-header-primary': '18 18 18', // #121212 (surface)
  'rgb-header-hover': '30 42 26', // #1e2a1a (primaryContainer)
  'rgb-header-button-hover': '30 42 26', // #1e2a1a

  // Surface colors
  'rgb-surface-active': '30 42 26', // #1e2a1a
  'rgb-surface-active-alt': '42 56 40', // #2a3828
  'rgb-surface-hover': '30 42 26', // #1e2a1a
  'rgb-surface-hover-alt': '42 56 40', // #2a3828
  'rgb-surface-primary': '11 15 12', // #0b0f0c (background)
  'rgb-surface-primary-alt': '18 18 18', // #121212 (surface)
  'rgb-surface-primary-contrast': '30 42 26', // #1e2a1a
  'rgb-surface-secondary': '18 18 18', // #121212
  'rgb-surface-secondary-alt': '22 28 23', // #161c17
  'rgb-surface-tertiary': '30 42 26', // #1e2a1a
  'rgb-surface-tertiary-alt': '30 42 26', // #1e2a1a
  'rgb-surface-dialog': '18 18 18', // #121212
  'rgb-surface-submit': '183 255 0', // #b7ff00 (primary)
  'rgb-surface-submit-hover': '154 217 0', // #9ad900
  'rgb-surface-destructive': '255 107 107', // #ff6b6b (error)
  'rgb-surface-destructive-hover': '229 85 85', // #e55555
  'rgb-surface-chat': '30 42 26', // #1e2a1a

  // Border colors
  'rgb-border-light': '30 42 26', // #1e2a1a
  'rgb-border-medium': '47 61 44', // #2f3d2c
  'rgb-border-medium-alt': '47 61 44', // #2f3d2c
  'rgb-border-heavy': '138 155 136', // #8a9b88
  'rgb-border-xheavy': '183 255 0', // #b7ff00 (outline)

  // Brand colors
  'rgb-brand-purple': '183 255 0', // #b7ff00 (primary)

  // Presentation
  'rgb-presentation': '11 15 12', // #0b0f0c

  // Utility colors
  'rgb-background': '11 15 12', // #0b0f0c
  'rgb-foreground': '231 242 231', // #e7f2e7
  'rgb-primary': '183 255 0', // #b7ff00
  'rgb-primary-foreground': '0 0 0', // #000000
  'rgb-secondary': '30 42 26', // #1e2a1a
  'rgb-secondary-foreground': '231 242 231', // #e7f2e7
  'rgb-muted': '30 42 26', // #1e2a1a
  'rgb-muted-foreground': '138 155 136', // #8a9b88
  'rgb-accent': '30 42 26', // #1e2a1a
  'rgb-accent-foreground': '231 242 231', // #e7f2e7
  'rgb-destructive-foreground': '0 0 0', // #000000
  'rgb-border': '47 61 44', // #2f3d2c
  'rgb-input': '47 61 44', // #2f3d2c
  'rgb-ring': '183 255 0', // #b7ff00
  'rgb-card': '18 18 18', // #121212
  'rgb-card-foreground': '231 242 231', // #e7f2e7
};
