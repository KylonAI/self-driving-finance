// Minimal runtime stub for unit tests and offline dry runs.
export const ctx = { workspaceId: "__WORKSPACE_ID__", trigger: { kind: "manual" } };
export const state = {
  async get() { return { found: false, state: {} }; },
  async set() { return { saved: true }; },
};
export const app = {
  async call() { return {}; },
};
