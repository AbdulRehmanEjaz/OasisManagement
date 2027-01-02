import { redirect } from "next/navigation";
import { requireHrAffairs } from "@/lib/hraffairs/store";
import HrAffairsApp from "@/components/hraffairs/app";
import "./hraffairs.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "ADVACON · HR & Employee Affairs",
  description:
    "Manage employee leave & travel requests, digital bilingual forms, loan applications, and HR approvals.",
};

export default async function Page() {
  let profile;
  try {
    ({ profile } = await requireHrAffairs(false));
  } catch {
    redirect("/hraffairs/login");
  }
  return <HrAffairsApp profile={profile} />;
}
