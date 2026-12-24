export function chartScale(values: bigint[]) {
  let high = 0n, low = 0n;
  for (const value of values) {
    if (value > high) high = value;
    if (value < low) low = value;
  }
  const span = high - low || 1n;
  // Only the final CSS percentage is converted to a floating point number.
  const percent = (part: bigint) => Number(part * 10000n / span) / 100;
  const baseline = percent(-low);
  return {
    baseline,
    bar(value: bigint) {
      return {
        bottom: (value < 0n ? percent(value - low) : baseline) + "%",
        height: percent(value < 0n ? -value : value) + "%",
      };
    },
  };
}

export const monthNames = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
export const money = (value: string) => BigInt(value).toLocaleString("fa-IR");
export const dateFormat = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" });
