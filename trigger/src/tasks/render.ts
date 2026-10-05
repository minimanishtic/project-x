import { task } from "@trigger.dev/sdk";
import { buildDeps } from "../deps";
import { docRender } from "../limits";
import { renderAssignment } from "../render";

export const renderAssignmentTask = task({
  id: "render-assignment",
  concurrency: [docRender],
  run: async (payload: { assignmentId: string }) => {
    const d = buildDeps(async () => {});
    return { path: await renderAssignment(d.db, d.storage.upload, payload.assignmentId) };
  },
});
