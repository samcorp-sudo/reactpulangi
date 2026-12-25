const CALLSIGN_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/-]{1,9}$/;

export function isValidCallsign(callsign: string): boolean {
  return CALLSIGN_PATTERN.test(callsign.trim());
}

export function normalizeCallsign(callsign: string): string {
  return callsign.trim().toUpperCase();
}
