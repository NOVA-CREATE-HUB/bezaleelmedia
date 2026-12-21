import { data } from "react-router";

/** Any path without a page renders the root error boundary as a real 404. */
export function loader() {
  throw data("Not found", { status: 404 });
}

export default function NotFound() {
  return null;
}
