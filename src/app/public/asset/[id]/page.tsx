import PublicAssetView from "@/components/assets/public-asset";
import "@/app/assets/assets.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "ADVACON AssetTrack · Asset Lookup",
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PublicAssetView id={id} />;
}
