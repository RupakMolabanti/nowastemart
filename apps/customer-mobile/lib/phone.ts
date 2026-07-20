/** Australian mobile (+61 / 04) or general international 8–15 digits. */
export function isValidPhone(phone: string): boolean {
  const digits = phone.trim().replace(/[^\d+]/g, "");
  if (/^(\+?61|0)?4\d{8}$/.test(digits)) return true;
  return /^\+?[1-9]\d{7,14}$/.test(digits);
}

export function phoneValidationMessage(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) return "Enter a contact phone number for delivery.";
  if (!isValidPhone(trimmed)) return "Enter a valid phone number (e.g. 04XX XXX XXX or +61…).";
  return null;
}
