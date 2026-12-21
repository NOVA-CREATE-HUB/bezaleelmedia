import type { ComponentProps } from "react";
import { Link } from "react-router";

import { isInternal } from "~/lib/nav";

type Props = Omit<ComponentProps<"a">, "href"> & {
  to: string;
  /** The CMS menu item's "open in new tab" switch. */
  newTab?: boolean;
};

/** A CMS link: client-side navigation inside the site, a plain anchor outside it. */
export function SmartLink({ to, newTab = false, children, ...rest }: Props) {
  const tab = newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  if (isInternal(to) && !newTab) {
    return (
      <Link to={to} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={to} rel="noopener noreferrer" {...tab} {...rest}>
      {children}
    </a>
  );
}
