export function moneyDigits(text: string) {
  const digits = text.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
  if (!/^[0-9,٬]*$/.test(digits)) return null;
  return digits.replace(/[,٬]/g, "").replace(/^0+(?=\d)/, "");
}

export function displayMoney(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, "٬")
    .replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}
