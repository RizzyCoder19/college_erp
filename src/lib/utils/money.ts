/**
 * Central Currency Precision Utility (Integer Paise Arithmetic)
 *
 * Prevents IEEE-754 binary floating-point drift across SQLite Float fields
 * (e.g. 0.1 + 0.2 !== 0.3 or 0.00000000000001 remainder blocking exact final payments).
 *
 * NOTE: Prisma schema retains Float columns in SQLite for backward compatibility;
 * all arithmetic and comparisons convert to integer paise (1 INR = 100 paise)
 * before rounding back to 2-decimal rupee amounts via fromPaise().
 */

export function isFiniteMoneyNumber(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isFinite(amount) && !Number.isNaN(amount);
}

export function toPaise(amount: number): number {
  if (!isFiniteMoneyNumber(amount)) {
    throw new Error("Invalid monetary amount: must be a finite number.");
  }
  return Math.round(amount * 100);
}

export function fromPaise(paise: number): number {
  if (!isFiniteMoneyNumber(paise)) {
    throw new Error("Invalid paise value: must be a finite number.");
  }
  return Math.round(paise) / 100;
}

export function sumPaise(amounts: readonly number[]): number {
  let total = 0;
  for (const a of amounts) {
    total += toPaise(a);
  }
  return total;
}

export function isValidPositiveMoney(amount: unknown): amount is number {
  return isFiniteMoneyNumber(amount) && toPaise(amount) > 0;
}

export function isValidNonNegativeMoney(amount: unknown): amount is number {
  return isFiniteMoneyNumber(amount) && toPaise(amount) >= 0;
}

export function formatInr(amount: number, showDecimals = true): string {
  const safe = fromPaise(toPaise(isFiniteMoneyNumber(amount) ? amount : 0));
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
];

function twoDigitWords(n: number): string {
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  let n = Math.floor(num);
  const parts: string[] = [];

  const crores = Math.floor(n / 10000000);
  if (crores > 0) {
    parts.push(`${integerToIndianWords(crores)} Crore`);
    n %= 10000000;
  }

  const lakhs = Math.floor(n / 100000);
  if (lakhs > 0) {
    parts.push(`${twoDigitWords(lakhs)} Lakh`);
    n %= 100000;
  }

  const thousands = Math.floor(n / 1000);
  if (thousands > 0) {
    parts.push(`${twoDigitWords(thousands)} Thousand`);
    n %= 1000;
  }

  const hundreds = Math.floor(n / 100);
  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
    n %= 100;
  }

  if (n > 0) {
    parts.push(twoDigitWords(n));
  }

  return parts.join(" ");
}

export function amountToWordsInr(amount: number): string {
  if (!isFiniteMoneyNumber(amount) || amount < 0) {
    return "";
  }
  const totalPaise = toPaise(amount);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  if (rupees === 0 && paise === 0) {
    return "Rupees Zero Only";
  }

  const rupeePart = rupees > 0 ? `Rupees ${integerToIndianWords(rupees)}` : "";
  const paisePart = paise > 0 ? `Paise ${twoDigitWords(paise)}` : "";

  if (rupeePart && paisePart) {
    return `${rupeePart} and ${paisePart} Only`;
  }
  return `${rupeePart || paisePart} Only`;
}
