/** Shared visual tokens for Ant Design and the application shell. */
export const DESIGN_COLORS = {
  primary: '#243d53',
  primaryHover: '#35556f',
  primarySoft: '#edf2f6',
  background: '#f4f6f5',
  surface: '#ffffff',
  text: '#202d38',
  secondary: '#596776',
  border: '#dce3e3',
  subtle: '#f7f9f8',
  gold: '#96652a',
  goldSoft: '#faf4e9',
  blueSoft: '#edf5fa',
  success: '#18734e',
  danger: '#b73636',
} as const;

export const DESIGN_FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export const designVariables = Object.fromEntries(
  Object.entries(DESIGN_COLORS).map(([name, value]) => [
    `--app-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
    value,
  ]),
);
