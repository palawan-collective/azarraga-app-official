import { redirect } from "next/navigation";

/**
 * The app opens on the staff workspace: quotes, invoices, customers and money
 * in one place. The product catalog still lives at /catalog.
 */
export default function Home() {
  redirect("/work");
}
