import { redirect } from "next/navigation";
import { requireAssets } from "@/lib/assets/store";
import AssetsApp from "@/components/assets/app";
import "./assets.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "ADVACON · Asset Management",
  description:
    "Track IT hardware, office assets, assignments, QR labels, and reports.",
};

export default async function Page() {
  let profile;
  try {
    ({ profile } = await requireAssets(false));
  } catch {
    redirect("/assets/login");
  }
  return <AssetsApp profile={profile} />;
}
