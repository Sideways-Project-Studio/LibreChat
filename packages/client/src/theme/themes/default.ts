import { IThemeRGB } from '../types';

/**
 * Default light theme — lime brand accents on light surfaces
 */
export const defaultTheme: IThemeRGB = {
  // Text colors
  'rgb-text-primary': '11 15 12', // #0b0f0c (background used as ink)
  'rgb-text-secondary': '138 155 136', // #8a9b88
  'rgb-text-secondary-alt': '138 155 136', // #8a9b88
  'rgb-text-tertiary': '138 155 136', // #8a9b88
  'rgb-text-warning': '245 158 11', // #f59e0b (amber-500)

  // Ring colors
  'rgb-ring-primary': '183 255 0', // #b7ff00

  // Header colors
  'rgb-header-primary': '255 255 255', // #fff
  'rgb-header-hover': '231 242 231', // #e7f2e7
  'rgb-header-button-hover': '231 242 231', // #e7f2e7

  // Surface colors
  'rgb-surface-active': '231 242 231', // #e7f2e7
  'rgb-surface-active-alt': '213 226 213', // #d5e2d5
  'rgb-surface-hover': '231 242 231', // #e7f2e7
  'rgb-surface-hover-alt': '213 226 213', // #d5e2d5
  'rgb-surface-primary': '255 255 255', // #fff
  'rgb-surface-primary-alt': '244 248 244', // #f4f8f4
  'rgb-surface-primary-contrast': '231 242 231', // #e7f2e7
  'rgb-surface-secondary': '244 248 244', // #f4f8f4
  'rgb-surface-secondary-alt': '231 242 231', // #e7f2e7
  'rgb-surface-tertiary': '231 242 231', // #e7f2e7
  'rgb-surface-tertiary-alt': '255 255 255', // #fff
  'rgb-surface-dialog': '255 255 255', // #fff
  'rgb-surface-submit': '183 255 0', // #b7ff00
  'rgb-surface-submit-hover': '154 217 0', // #9ad900
  'rgb-surface-destructive': '255 107 107', // #ff6b6b
  'rgb-surface-destructive-hover': '229 85 85', // #e55555
  'rgb-surface-chat': '255 255 255', // #fff

  // Border colors
  'rgb-border-light': '213 226 213', // #d5e2d5
  'rgb-border-medium': '138 155 136', // #8a9b88
  'rgb-border-medium-alt': '138 155 136', // #8a9b88
  'rgb-border-heavy': '138 155 136', // #8a9b88
  'rgb-border-xheavy': '30 42 26', // #1e2a1a

  // Brand colors
  'rgb-brand-purple': '183 255 0', // #b7ff00

  // Presentation
  'rgb-presentation': '255 255 255', // #fff

  // Utility colors
  'rgb-background': '255 255 255', // #fff
  'rgb-foreground': '11 15 12', // #0b0f0c
  'rgb-primary': '183 255 0', // #b7ff00
  'rgb-primary-foreground': '0 0 0', // #000000
  'rgb-secondary': '231 242 231', // #e7f2e7
  'rgb-secondary-foreground': '11 15 12', // #0b0f0c
  'rgb-muted': '231 242 231', // #e7f2e7
  'rgb-muted-foreground': '138 155 136', // #8a9b88
  'rgb-accent': '231 242 231', // #e7f2e7
  'rgb-accent-foreground': '11 15 12', // #0b0f0c
  'rgb-destructive-foreground': '0 0 0', // #000000
  'rgb-border': '213 226 213', // #d5e2d5
  'rgb-input': '213 226 213', // #d5e2d5
  'rgb-ring': '183 255 0', // #b7ff00
  'rgb-card': '244 248 244', // #f4f8f4
  'rgb-card-foreground': '11 15 12', // #0b0f0c
};
