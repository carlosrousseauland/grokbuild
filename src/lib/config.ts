export const DEFAULT_BOARD_ID = "5033035539";
export const BOARD_URL = "https://landman-companies.monday.com/boards/5033035539";
export const MONDAY_API_URL = "https://api.monday.com/v2";

export function getBoardId(): string {
  const fromEnv = process.env.MONDAY_BOARD_ID?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : DEFAULT_BOARD_ID;
}

export function getMondayToken(): string {
  return process.env.MONDAY_API_TOKEN?.trim() ?? "";
}

export function isLiveMode(): boolean {
  return getMondayToken().length > 0;
}
