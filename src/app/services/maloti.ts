/** A price in maloti, written as the mobile app does: M1,200 (cents only when there are some). */
export function maloti(value: number): string {
  return `M${value.toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
