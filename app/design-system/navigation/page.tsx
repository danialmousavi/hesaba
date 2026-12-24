import { notFound } from "next/navigation";
import { Workspace } from "@/app/(app)/dashboard/workspace";
import { Showcase } from "../showcase";

export default function NavigationPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Workspace date="شنبه ۱۵ فروردین ۱۴۰۵" signOut={null}>
    <Showcase />
  </Workspace>;
}
