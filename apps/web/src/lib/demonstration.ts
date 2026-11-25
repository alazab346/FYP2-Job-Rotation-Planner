/** Text of the demonstration notice, or null in normal mode (docs/decisions.md X-15). */
export function demonstrationNotice(settings: { demonstrationMode: boolean; businessDate: string } | undefined, realDate: string): string | null {
  if (!settings?.demonstrationMode) return null;
  return `The business date is ${settings.businessDate} (the real date is ${realDate}). Month defaults and date limits follow the demonstration date; sign-in sessions and audit times use real time.`;
}
