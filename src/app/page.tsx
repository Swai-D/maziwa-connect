import { redirect } from "next/navigation";
import { homeFor } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/guard";

export default async function Home() {
  const session = await getSession();
  redirect(session ? homeFor(session.role) : "/login");
}
