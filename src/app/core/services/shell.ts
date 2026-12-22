import { signal } from '@angular/core';

/** Below this width the sidebar becomes a drawer. Matches `$drawer-breakpoint` in the styles. */
const DRAWER_QUERY = '(max-width: 767px)';

export const drawerOpen = signal(false);
export const sidebarCollapsed = signal(false);

// A wider window shows the sidebar next to the page, so the page must not stay locked.
globalThis.matchMedia?.(DRAWER_QUERY).addEventListener('change', (query) => {
  if (!query.matches) drawerOpen.set(false);
});

export function toggleSidebar() {
  if (matchMedia(DRAWER_QUERY).matches) drawerOpen.update((open) => !open);
  else sidebarCollapsed.update((collapsed) => !collapsed);
}
