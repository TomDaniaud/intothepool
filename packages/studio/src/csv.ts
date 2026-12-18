/** Export CSV lisible par Excel et Numbers en français : point-virgule et UTF-8 annoncé */
export function toCsv(header: string[], rows: Array<Array<string | number | null>>): string {
  const cell = (value: string | number | null) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value).replace(".", ",");
    // Un texte qui commence comme une formule serait exécuté par le tableur
    const safe = /^[=@\t\r]|^[+-](?![\d.,:]+$)/.test(value) ? `'${value}` : value;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `\uFEFF${[header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
