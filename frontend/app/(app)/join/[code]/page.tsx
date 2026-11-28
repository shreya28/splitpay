import type { Metadata } from "next";
import { JoinGroup } from "@/components/JoinGroup";

export const metadata: Metadata = { title: "Join group" };
export const instant = false;

export default function JoinPage() {
  return <JoinGroup />;
}
