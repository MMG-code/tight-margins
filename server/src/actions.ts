import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const matchSummary = z.object({
  id: z.number(),
  status: z.enum(["playing", "finished"]),
  player1: z.string(),
  player2: z.string(),
  spanStart: z.number(),
  mode: z.string().nullable(),
  leagues: z.string().nullable(),
  teamSize: z.number().nullable(),
  winner: z.string().nullable(),
  score1: z.number().nullable(),
  score2: z.number().nullable(),
  updatedAt: z.string(),
});

const careerSummary = z.object({
  id: z.number(),
  managerName: z.string(),
  club: z.string(),
  season: z.number(),
  updatedAt: z.string(),
});

export const Actions = {
  listMatches: defineAction({
    description:
      "Lists saved games (in progress and finished), newest first, for resume and head-to-head history.",
    request: z.object({ limit: z.number().int().positive().max(100).default(50) }),
    response: z.object({ matches: z.array(matchSummary) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.matches)
        .orderBy(desc(schema.matches.updatedAt))
        .limit(args.limit);
      return {
        matches: rows.map((r) => ({
          id: r.id,
          status: r.status,
          player1: r.player1,
          player2: r.player2,
          spanStart: r.spanStart,
          mode: r.mode,
          leagues: r.leagues,
          teamSize: r.teamSize,
          winner: r.winner,
          score1: r.score1,
          score2: r.score2,
          updatedAt: r.updatedAt.toISOString(),
        })),
      };
    },
  }),

  getMatch: defineAction({
    description: "Loads one saved game's full state so it can be resumed.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ state: z.string().nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.matches)
        .where(eq(schema.matches.id, args.id))
        .limit(1);
      return { state: rows[0]?.state ?? null };
    },
  }),

  saveMatch: defineAction({
    description:
      "Creates or updates a saved game (autosave during play, final result at full time).",
    request: z.object({
      id: z.number().int().positive().nullable(),
      status: z.enum(["playing", "finished"]),
      player1: z.string().trim().min(1).max(40),
      player2: z.string().trim().min(1).max(40),
      spanStart: z.number().int().min(1992).max(2019),
      mode: z.enum(["classic", "progressive"]).default("classic"),
      leagues: z.string().max(20).default("PL"),
      teamSize: z.union([z.literal(7), z.literal(11)]).default(7),
      winner: z.string().max(40).nullable(),
      score1: z.number().nullable(),
      score2: z.number().nullable(),
      state: z.string().min(2).max(500_000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = {
        status: args.status,
        player1: args.player1,
        player2: args.player2,
        spanStart: args.spanStart,
        mode: args.mode,
        leagues: args.leagues,
        teamSize: args.teamSize,
        winner: args.winner,
        score1: args.score1 == null ? null : Math.round(args.score1),
        score2: args.score2 == null ? null : Math.round(args.score2),
        state: args.state,
        updatedAt: new Date(),
      };
      let id = args.id;
      if (id == null) {
        const [row] = await db.insert(schema.matches).values(values).returning();
        if (!row) throw new Error("saveMatch: insert returned no rows");
        id = row.id;
      } else {
        await db.update(schema.matches).set(values).where(eq(schema.matches.id, id));
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteMatch: defineAction({
    description: "Deletes a saved game from the history.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.matches).where(eq(schema.matches.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listCareers: defineAction({
    description: "Lists saved manager-mode careers, newest first.",
    request: z.object({ limit: z.number().int().positive().max(50).default(20) }),
    response: z.object({ careers: z.array(careerSummary) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.careers)
        .orderBy(desc(schema.careers.updatedAt)).limit(args.limit);
      return { careers: rows.map((r) => ({
        id: r.id, managerName: r.managerName, club: r.club,
        season: r.season, updatedAt: r.updatedAt.toISOString(),
      })) };
    },
  }),

  getCareer: defineAction({
    description: "Loads one saved manager-mode career's full state.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ state: z.string().nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.careers)
        .where(eq(schema.careers.id, args.id)).limit(1);
      return { state: rows[0]?.state ?? null };
    },
  }),

  saveCareer: defineAction({
    description: "Creates or updates a saved manager-mode career (autosave).",
    request: z.object({
      id: z.number().int().positive().nullable(),
      managerName: z.string().trim().min(1).max(40),
      club: z.string().trim().min(1).max(60),
      season: z.number().int().min(2000).max(2050),
      state: z.string().min(2).max(8_000_000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = {
        managerName: args.managerName, club: args.club,
        season: args.season, state: args.state, updatedAt: new Date(),
      };
      let id = args.id;
      if (id == null) {
        const [row] = await db.insert(schema.careers).values(values).returning();
        if (!row) throw new Error("saveCareer: insert returned no rows");
        id = row.id;
      } else {
        await db.update(schema.careers).set(values).where(eq(schema.careers.id, id));
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteCareer: defineAction({
    description: "Deletes a saved manager-mode career.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.careers).where(eq(schema.careers.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;

