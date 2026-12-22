export const DEFAULT_OWNER_ADMIN_EMAIL = "emonhossain5081@gmail.com";

export function getOwnerAdminEmail(): string {
  return (process.env.OWNER_ADMIN_EMAIL || DEFAULT_OWNER_ADMIN_EMAIL)
    .trim()
    .toLowerCase();
}
