import type { Route } from "./+types/preview";

// Placeholder: replaced by the preview page.
export async function loader(_: Route.LoaderArgs) {
  return null;
}

export default function Preview() {
  return <h1>Preview</h1>;
}
