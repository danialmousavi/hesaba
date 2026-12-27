import "server-only";

export function presentationEnabled() {
  const name = process.env.HESABA_DEMO;
  if (!name || !/^hesaba_demo_[a-f0-9]{16}$/.test(name)) return false;
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/");
  return url.pathname === "/" + name && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}
