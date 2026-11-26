import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AssistantSettings, DataOrganizer } from "@/components/assistant-panel";
export default function AssistantPage() {
  return <AppShell><div className="page-head"><div><h1>Data Assistant</h1><p className="page-sub">Paste your OpenRouter API key in the box below, then select Save Key.</p></div><Link className="btn" href="/admin">All settings</Link></div><AssistantSettings /><DataOrganizer /></AppShell>;
}
