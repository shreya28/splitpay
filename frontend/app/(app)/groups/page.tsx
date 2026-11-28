import type { Metadata } from "next";
import { GroupsList } from "@/components/GroupsList";

export const metadata: Metadata = { title: "Groups" };
// Signed-in pages load their data in the browser after the auth check, so they can't render instantly.
export const instant = false;

export default function GroupsPage() {
  return <GroupsList />;
}
