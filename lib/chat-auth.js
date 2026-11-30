import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import clientPromise from "./mongodb";

const VISITOR_COOKIE = "petchatvisitor";
const ADMIN_COOKIE = "petadoption";

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getVisitorSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(VISITOR_COOKIE)?.value;

  if (!token) {
    return null;
  }

  const client = await clientPromise;
  const session = await client
    .db()
    .collection("chatSessions")
    .findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    });

  if (!session) {
    return null;
  }

  return {
    visitorId: session.visitorId,
  };
}

export async function isChatAdmin() {
  const cookieStore = await cookies();
  const adminCookie = cookieStore.get(ADMIN_COOKIE)?.value ?? "";

  return Boolean(
    adminCookie &&
    process.env.SESSIONCOOKIEVALUE &&
    adminCookie === process.env.SESSIONCOOKIEVALUE,
  );
}
