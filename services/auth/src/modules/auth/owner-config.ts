export const DEFAULT_OWNER_ADMIN_EMAIL = "emonhossain5081@gmail.com";

// This is the explicitly designated FixBari owner identity. Do not allow a
// deployment variable to silently redirect or replace the owner account.
export function getOwnerAdminEmail(): string {
  return DEFAULT_OWNER_ADMIN_EMAIL;
}
