import type { Metadata } from "next";
import { GroupView } from "@/components/GroupView";

export const metadata: Metadata = { title: "Group" };
export const instant = false;

export default function GroupPage() {
  return <GroupView />;
}
