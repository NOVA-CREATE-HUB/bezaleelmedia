import { useEffect, useRef, type ChangeEvent } from "react";
import { useSubmit } from "react-router";

/**
 * Search as you type: once typing stops for `delay` ms, the search box's form
 * is sent as a GET, replacing the history entry so Back skips each keystroke.
 * The box keeps focus because its form is no longer keyed by the query; when
 * the query changes from outside (a Clear link, the back button) the box is
 * brought back in step with it.
 */
export function useLiveSearch(current: string, delay = 300) {
  const submit = useSubmit();
  const ref = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const box = ref.current;
    if (box && document.activeElement !== box && box.value !== current) box.value = current;
  }, [current]);

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const box = event.currentTarget;
    const form = box.form;
    if (!form) return;
    clearTimeout(timer.current);
    // Pressing Search or Show sends the form itself: drop the pending one.
    form.addEventListener("submit", () => clearTimeout(timer.current), { once: true });
    timer.current = setTimeout(() => {
      if (box.value.trim() === current) return;
      const fields = new FormData(form);
      fields.delete("page");
      // A newer navigation (another keystroke, the Show button) cancels this one; that's expected.
      submit(fields, { method: "get", replace: true, preventScrollReset: true }).catch(() => {});
    }, delay);
  }

  return { ref, onChange };
}
