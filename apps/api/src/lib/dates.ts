/** "YYYY-MM-DD" (a calendar date, stored in a DATE column) -> Date at UTC midnight. */
export const fromIsoDate = (value: string) => new Date(`${value}T00:00:00Z`);

/** DATE column value -> "YYYY-MM-DD". */
export const toIsoDate = (value: Date) => value.toISOString().slice(0, 10);

/** Today's calendar date on the server, in local time ("YYYY-MM-DD"). */
export const todayIso = () => new Date().toLocaleDateString("en-CA");
