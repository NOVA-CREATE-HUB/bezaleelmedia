/** Reads a posted enquiry form into the API's body (public-api.md §4) and echoes the values back on errors. */
export function readEnquiry(form: FormData, kind: "booking" | "contact") {
  const get = (key: string) => String(form.get(key) ?? "").trim();
  const values = {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    service: get("service"),
    preferred_date: get("preferred_date"),
    location: get("location"),
    budget: get("budget"),
    description: get("description"),
    consent: form.get("consent") === "yes",
  };
  const body: Record<string, unknown> = {
    kind,
    name: values.name,
    email: values.email,
    description: values.description,
    consent: values.consent,
    website: get("website"),
  };
  if (values.phone) body.phone = values.phone;
  if (kind === "booking") {
    body.service = values.service;
    body.budget = values.budget ? Number(values.budget) : null;
    if (values.preferred_date) body.preferred_date = values.preferred_date;
    if (values.location) body.location = values.location;
  }
  return { values, body };
}

export type EnquiryValues = ReturnType<typeof readEnquiry>["values"];

/** Today in Accra, as YYYY-MM-DD, for the date picker's minimum. */
export function todayInAccra(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
}
