/** How a person would write down an account: `@name`, `in/name`, a phone number or an address. */
export function handleOf(href: string) {
  const { protocol, hostname, pathname } = new URL(href);
  if (protocol === "mailto:") return pathname;
  const path = pathname.split("/").filter(Boolean);
  if (path[0] === "in") return path.join("/");
  const account = path.at(-1) ?? hostname;
  if (!/^\d{9,}$/.test(account)) return `@${account}`;
  const [, country, rest = ""] = /^(\d{1,3})(\d{9})$/.exec(account) ?? [];
  return country ? `+${country} ${rest.replace(/(\d{3})(?=\d)/g, "$1 ")}` : `+${account}`;
}
