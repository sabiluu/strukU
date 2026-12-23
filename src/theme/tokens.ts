/**
 * Token desain strukU — estetika kertas struk yang bersih dan kontras tinggi.
 * Semua target sentuh minimal 48 dp (PRD bagian 7).
 */
export const colors = {
  paper: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EFE7',
  border: '#E5E0D5',
  borderStrong: '#CFC7B8',
  ink: '#14171A',
  inkSecondary: '#4B5563',
  inkMuted: '#6B7280',
  primary: '#0F766E',
  primaryPressed: '#0B5D57',
  primarySoft: '#E6F4F1',
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;

export const MIN_TOUCH = 48;
