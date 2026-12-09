declare module "@kylon/workflow-sdk" {
  export interface TriggerContext {
    kind: "webhook" | "cron" | "manual" | "record_change" | "event";
    bodyJson?: unknown;
  }

  export const ctx: {
    workspaceId: string;
    roomId?: string;
    trigger: TriggerContext;
  };

  export const state: {
    get(options?: { includeCurrentRun?: boolean }): Promise<{ found?: boolean; state?: Record<string, unknown> }>;
    set(
      nextState: Record<string, unknown>,
      meta?: { schemaVersion?: string; businessDate?: string; validationStatus?: string },
    ): Promise<{ saved?: boolean }>;
  };

  export const app: {
    call(
      appId: string,
      request: {
        method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
        path: string;
        query?: Record<string, string>;
        body?: unknown;
      },
    ): Promise<any>;
  };
}
