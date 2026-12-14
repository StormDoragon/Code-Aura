// Accept only a single address. A comma-separated list is ignored so a caller
// cannot append an address to a header the host did not overwrite.
export function networkAddress(value: string) {
  const ip = value.trim();
  if (!ip || ip.length > 64 || /[\s,]/.test(ip)) return null;

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const parts = ip.split(".");
    if (parts.some((part) => part.length > 1 && part.startsWith("0"))) return null;
    if (parts.every((part) => Number(part) <= 255)) return parts.join(".");
    return null;
  }

  if (!ip.includes(":") || ip.includes("%")) return null;
  try {
    const hostname = new URL("http://[" + ip + "]").hostname;
    return hostname.includes(":") ? hostname : null;
  } catch {
    return null;
  }
}
