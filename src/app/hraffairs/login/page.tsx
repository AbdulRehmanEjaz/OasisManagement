import Login from "@/components/login";

export const metadata = {
  title: "ADVACON · HR & Employee Affairs Login",
};

export default function Page() {
  return (
    <Login
      destination="/hraffairs"
      heading="Welcome to HR & Employee Affairs"
    />
  );
}
