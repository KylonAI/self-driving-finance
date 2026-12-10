export type QueryParams = Readonly<
  Record<string, string | number | boolean | null | undefined>
>;

export const queryKeys = {
  workspaceMembers: () => ["workspace", "members"] as const,
  team: {
    me: () => ["team", "me"] as const,
    access: () => ["team", "access"] as const,
    match: () => ["team", "match"] as const,
    board: () => ["team", "board"] as const,
    payments: () => ["team", "payment_details"] as const,
    payment: (id: string) => ["team", "payment_details", id] as const,
    posts: () => ["team", "post_submissions"] as const,
  },
};
