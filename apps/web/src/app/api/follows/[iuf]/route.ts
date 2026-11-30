import {
  FollowLimitError,
  followSwimmer,
  getSwimmer,
  isFollowing,
  setFollowMuted,
  unfollowSwimmer,
} from "@intothepool/core";
import { getCurrentUser } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

type Context = { params: Promise<{ iuf: string }> };
const noStore = { "Cache-Control": "no-store" };

async function resolve(context: Context) {
  const { iuf } = await context.params;
  if (!/^\d+$/.test(iuf))
    return { error: Response.json({ error: "not_found" }, { status: 404, headers: noStore }) };
  const user = await getCurrentUser();
  if (!user)
    return {
      error: Response.json({ error: "unauthenticated" }, { status: 401, headers: noStore }),
    };
  return { iuf, user };
}

/** Le compte connecté suit-il ce nageur ? */
export async function GET(_request: Request, context: Context) {
  const r = await resolve(context);
  if ("error" in r) return r.error;
  return Response.json(
    { following: await isFollowing(getDb(), r.user.id, r.iuf) },
    { headers: noStore },
  );
}

export async function POST(_request: Request, context: Context) {
  const r = await resolve(context);
  if ("error" in r) return r.error;
  if (!(await getSwimmer(getDb(), r.iuf)))
    return Response.json({ error: "not_found" }, { status: 404, headers: noStore });
  try {
    await followSwimmer(getDb(), r.user.id, r.iuf);
  } catch (error) {
    if (error instanceof FollowLimitError) {
      return Response.json(
        { error: "limit", message: error.message },
        { status: 409, headers: noStore },
      );
    }
    throw error;
  }
  return Response.json({ following: true }, { headers: noStore });
}

export async function DELETE(_request: Request, context: Context) {
  const r = await resolve(context);
  if ("error" in r) return r.error;
  await unfollowSwimmer(getDb(), r.user.id, r.iuf);
  return Response.json({ following: false }, { headers: noStore });
}

/** Coupe ou réactive les notifications d'un nageur suivi : `{ muted: boolean }` */
export async function PATCH(request: Request, context: Context) {
  const r = await resolve(context);
  if ("error" in r) return r.error;
  const body = (await request.json().catch(() => null)) as { muted?: unknown } | null;
  if (typeof body?.muted !== "boolean")
    return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  if (!(await setFollowMuted(getDb(), r.user.id, r.iuf, body.muted)))
    return Response.json({ error: "not_following" }, { status: 404, headers: noStore });
  return Response.json({ muted: body.muted }, { headers: noStore });
}
