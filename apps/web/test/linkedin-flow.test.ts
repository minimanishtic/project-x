// Q71 (D238): what the product asks after a LinkedIn invitation is marked sent. In order: did they accept, the message
// with the brief, a reply, the one follow-up. A reply is asked for only once the message with the brief has gone out.
import { describe, expect, it } from "vitest";
import { linkedInStep } from "../lib/linkedin-flow";

const msg = (kind: string, status: string) => ({ id: `${kind}-id`, kind, status, body: `${kind} body`, eligible_at: null });

describe("linkedInStep", () => {
  it("asks whether they accepted first, and does not ask for a reply yet", () => {
    expect(linkedInStep({ reply_type: null }, [msg("follow_up_1", "draft"), msg("follow_up_2", "draft")])).toEqual({ step: "ask_accepted", briefId: "follow_up_1-id", replied: false });
  });

  it("shows the message with the brief once they accepted", () => {
    const s = linkedInStep({ reply_type: null }, [msg("follow_up_1", "approved"), msg("follow_up_2", "draft")]);
    expect(s).toMatchObject({ step: "send_brief", brief: { id: "follow_up_1-id", body: "follow_up_1 body" } });
  });

  it("asks for a reply only after the message with the brief was sent, with the follow-up still to come", () => {
    const s = linkedInStep({ reply_type: null }, [msg("follow_up_1", "sent"), msg("follow_up_2", "draft")]);
    expect(s).toMatchObject({ step: "await_reply", followUp: { id: "follow_up_2-id", status: "draft" } });
  });

  it("keeps the message with the brief on offer when a reply was recorded before it went out", () => {
    expect(linkedInStep({ reply_type: "interested" }, [msg("follow_up_1", "draft"), msg("follow_up_2", "cancelled")])).toEqual({ step: "ask_accepted", briefId: "follow_up_1-id", replied: true });
    expect(linkedInStep({ reply_type: "interested" }, [msg("follow_up_1", "approved"), msg("follow_up_2", "cancelled")])).toMatchObject({ step: "send_brief" });
  });

  it("is done once there is a reply and nothing left to send", () => {
    expect(linkedInStep({ reply_type: "interested" }, [msg("follow_up_1", "sent"), msg("follow_up_2", "cancelled")])).toEqual({ step: "done" });
    expect(linkedInStep({ reply_type: "no" }, [msg("follow_up_1", "cancelled"), msg("follow_up_2", "cancelled")])).toEqual({ step: "done" });
  });

  it("falls back to asking for a reply when there is no message with the brief (older data, or it was cancelled)", () => {
    expect(linkedInStep({ reply_type: null }, [])).toEqual({ step: "await_reply", followUp: null });
    expect(linkedInStep({ reply_type: null }, [msg("follow_up_1", "cancelled"), msg("follow_up_2", "cancelled")])).toEqual({ step: "await_reply", followUp: null });
  });
});
