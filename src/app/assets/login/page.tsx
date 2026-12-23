import Login from "@/components/login";

export const metadata = {
  title: "ADVACON · Asset Management Login",
};

export default function Page() {
  return (
    <Login
      destination="/assets"
      heading="Welcome to Asset Management"
    />
  );
}
