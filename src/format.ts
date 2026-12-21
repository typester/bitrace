// Numbers as the page shows them: 46,374,525 in full, 4.53M and 338k short.

function millions(n: number): string {
  return `${(n / 1e6).toFixed(2).replace(/\.?0+$/, "")}M`;
}

/** 4.53M, 352k, 812. */
export function short(n: number): string {
  if (n >= 999_500) return millions(n);
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

export function count(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}
