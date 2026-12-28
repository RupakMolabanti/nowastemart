/** Temporarily hidden from the manager. Set a flag to false to bring that feature back. */
export const HIDDEN_MANAGER_FEATURES = {
  todos: true,
  restockPlanning: true,
  analytics: true,
} as const;

export const HIDDEN_MANAGER_ROUTES = [
  ...(HIDDEN_MANAGER_FEATURES.todos ? ["/todos"] : []),
  ...(HIDDEN_MANAGER_FEATURES.restockPlanning ? ["/restock-planning"] : []),
  ...(HIDDEN_MANAGER_FEATURES.analytics ? ["/analytics"] : []),
] as const;

export function isHiddenManagerPath(pathname: string): boolean {
  return HIDDEN_MANAGER_ROUTES.some((href) => pathname === href || pathname.startsWith(`${href}/`));
}
