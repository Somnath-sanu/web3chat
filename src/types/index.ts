export const SANDBOX_TIMEOUT = 60_000 * 30; // 30 minutes - more reasonable timeout
export type TreeItem = string | [string, ...TreeItem[]]