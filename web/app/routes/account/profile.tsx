import type { Route } from "./+types/profile";

// Placeholder: replaced by the portal's real module.
export async function loader(_: Route.LoaderArgs) {
  return null;
}

export default function Placeholder() {
  return <h1>Profile</h1>;
}
