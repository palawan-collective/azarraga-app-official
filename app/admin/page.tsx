import Link from "next/link";
import { AppShell } from "@/components/app-shell";
export default function AdminPage() {
  return <AppShell><div className="page-head"><div><h1>Settings</h1><p className="page-sub">OpenRouter API key, company details, products and quotation options.</p></div></div><div className="admin-card"><h2>Where to start</h2><p><Link href="/admin/assistant">OpenRouter API key — paste your key here</Link></p><p><Link href="/admin/settings">Company and document settings</Link></p><p><Link href="/admin/catalog?tab=products">Products and images</Link></p><p><Link href="/admin/catalog">Dropdown attributes</Link></p><p><Link href="/customers">Customers</Link></p></div></AppShell>;
}
