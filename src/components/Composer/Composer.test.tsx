import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { renderWithApp } from "@/test/render";
import { Composer, type ComposerField } from "./Composer";

const fields: ComposerField[] = [
  { name: "title", label: "Title", max: 10 },
  { name: "body", label: "Body", max: 20, multiline: true },
];

describe("Composer", () => {
  it("counts remaining characters by code point on the trimmed text", async () => {
    const r = renderWithApp(<Composer fields={fields} submitLabel="Post" onSubmit={vi.fn(async () => {})} />);
    expect(screen.getByText("10 characters left")).toBeTruthy();
    await r.user.type(screen.getByLabelText("Title"), "  👋é  ");
    expect(screen.getByText("8 characters left")).toBeTruthy();
    expect(screen.getByLabelText("Body").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Title").tagName).toBe("INPUT");
  });

  it("empty or over the limit disables submit", async () => {
    const r = renderWithApp(<Composer fields={fields} submitLabel="Post" onSubmit={vi.fn(async () => {})} />);
    const submit = screen.getByRole("button", { name: "Post" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await r.user.type(screen.getByLabelText("Body"), "   ");
    expect(submit.disabled).toBe(true);
    await r.user.type(screen.getByLabelText("Body"), "hi");
    expect(submit.disabled).toBe(false);
    await r.user.click(screen.getByLabelText("Title"));
    await r.user.paste("12345678901");
    expect(screen.getByText("1 character over the limit")).toBeTruthy();
    expect(submit.disabled).toBe(true);
  });

  it("sends trimmed values, disables while in flight and clears on success when asked", async () => {
    let release!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((res) => (release = res)));
    const r = renderWithApp(<Composer fields={fields} submitLabel="Post" onSubmit={onSubmit} resetOnSuccess />);
    await r.user.type(screen.getByLabelText("Body"), "  hello  ");
    await r.user.click(screen.getByRole("button", { name: "Post" }));
    expect(onSubmit).toHaveBeenCalledWith({ title: "", body: "hello" });
    expect((screen.getByRole("button", { name: "Post" }) as HTMLButtonElement).disabled).toBe(true);
    release();
    await waitFor(() => expect((screen.getByLabelText("Body") as HTMLTextAreaElement).value).toBe(""));
  });

  it("shows the mapped error and never retries", async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(429, "RATE_LIMITED", "x");
    });
    const r = renderWithApp(<Composer fields={fields} submitLabel="Post" onSubmit={onSubmit} />);
    await r.user.type(screen.getByLabelText("Body"), "hello");
    await r.user.click(screen.getByRole("button", { name: "Post" }));
    expect(await screen.findByText("Too many requests. Try again in a minute.")).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("Body") as HTMLTextAreaElement).value).toBe("hello");
  });

  it("a custom isEmpty and cancel are honoured", async () => {
    const onCancel = vi.fn();
    const r = renderWithApp(
      <Composer fields={fields} submitLabel="Post" onSubmit={vi.fn(async () => {})} isEmpty={() => false} onCancel={onCancel} />,
    );
    expect((screen.getByRole("button", { name: "Post" }) as HTMLButtonElement).disabled).toBe(false);
    await r.user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
