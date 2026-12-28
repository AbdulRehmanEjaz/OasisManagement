import { redirect } from "next/navigation";
import { requireHr } from "@/lib/hr/store";
import HrApp from "@/components/hr/app";
import "@/app/kpi/kpi.css";
import "./hr.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "ADVACON · Manpower & Equipment Management",
  description: "Workforce & Equipment Attendance Management System",
};

export default async function Page() {
  let profile;
  try {
    ({ profile } = await requireHr());
  } catch {
    redirect("/hr/login");
  }
  return <HrApp initialProfile={profile} />;
}
