// @vitest-environment happy-dom

import { CONTACT_FAIL_MESSAGE } from "@portfolio-stack/api/contact/constants";
import { afterEach, expect, it, vi } from "vitest";

import { enhanceContactPage } from "./enhance";

const { submit } = vi.hoisted(() => ({ submit: vi.fn() }));

vi.mock("../../lib/data/orpc", () => ({ orpc: { contact: { submit } } }));

function mountForm() {
  document.body.innerHTML = `
    <form data-contact-form>
      <input name="name" value="Ada">
      <input name="email" value="ada@example.com">
      <input name="message" value="Help with an M-Pesa checkout.">
      <input id="contact-privacy" name="privacyConsent" type="checkbox" value="true" checked>
      <button type="submit" data-contact-submit>Send</button>
      <div data-contact-status hidden></div>
    </form>
  `;
  enhanceContactPage(document.body);
  const form = document.querySelector("form") as HTMLFormElement;
  const status = form.querySelector("[data-contact-status]");
  return { form, status };
}

afterEach(() => {
  vi.doUnmock("./form-state");
  submit.mockReset();
  document.body.innerHTML = "";
});

it("warms form logic on input and submits once when it is ready", async () => {
  const pending = Promise.withResolvers<void>();
  const load = vi.fn();
  vi.doMock("./form-state", async (importOriginal) => {
    load();
    await pending.promise;
    return importOriginal();
  });
  submit.mockResolvedValue({ ok: true, message: "Thank you" });
  const { form, status } = mountForm();
  expect(load).not.toHaveBeenCalled();

  form.querySelector("input")?.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  form.requestSubmit();
  form.requestSubmit();
  expect(submit).not.toHaveBeenCalled();

  pending.resolve();
  await vi.waitFor(() => expect(status?.textContent).toBe("Thank you"));
  expect(submit).toHaveBeenCalledOnce();
});

it("shows the existing fallback for a failed chunk and allows another submit", async () => {
  vi.doMock("./form-state", () => {
    throw new Error("Chunk unavailable");
  });
  submit.mockResolvedValue({ ok: false, error: "Please try again later" });
  const { form, status } = mountForm();
  form.requestSubmit();
  await vi.waitFor(() => expect(status?.textContent).toBe(CONTACT_FAIL_MESSAGE));
  expect(submit).not.toHaveBeenCalled();

  vi.doUnmock("./form-state");
  form.requestSubmit();
  await vi.waitFor(() => expect(status?.textContent).toBe("Please try again later"));
  expect(submit).toHaveBeenCalledOnce();
});
