import { redirect } from "next/navigation";
import { homePathFor, requireUser } from "@/lib/auth/session";

// Home: send each user to their own area.
export default async function Home() {
  const user = await requireUser();
  redirect(homePathFor(user));
}
