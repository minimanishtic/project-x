// Which of the setup steps is open (FB4, D245). The CV is read in the background: once the file is uploaded the
// preferences step opens at once, and only "Start" waits for the reading. Kept apart from the page so it can be tested.

export type StepState = "done" | "current" | "locked";

export interface SetupInput {
  paid: boolean;
  /** profiles.cv_status: none, uploaded, parsing, parsed or failed. */
  cvStatus: string | null;
  /** A read CV is stored (it may be an older one while a replacement is being read). */
  hasCv: boolean;
  hasPrefs: boolean;
}

export interface SetupSteps {
  cv: { state: StepState; view: "upload" | "reading" | "failed" | "read" };
  preferences: { state: StepState; locked: string };
  start: { state: StepState; locked: string };
}

export function setupSteps({ paid, cvStatus, hasCv, hasPrefs }: SetupInput): SetupSteps {
  const reading = cvStatus === "parsing";
  const failed = cvStatus === "failed";
  const read = hasCv && cvStatus === "parsed";
  // A file has reached us, whatever became of it: the user can go on to preferences.
  const fileSent = hasCv || reading || failed;
  const canStart = paid && hasCv && !reading && hasPrefs;
  return {
    cv: { state: !paid ? "locked" : read ? "done" : "current", view: reading ? "reading" : failed ? "failed" : read ? "read" : "upload" },
    preferences: { state: !(paid && fileSent) ? "locked" : hasPrefs ? "done" : "current", locked: "After you upload your CV." },
    start: {
      state: canStart ? "current" : "locked",
      locked: !hasPrefs ? "After you save your preferences." : reading ? "When we have finished reading your CV." : "After we have read your CV.",
    },
  };
}
