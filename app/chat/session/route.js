import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash, randomBytes, randomUUID } from "node:crypto";

import clientPromise from "../../../lib/mongodb";

const COOKIE_NAME = "petchatvisitor";
const SESSION_DURATION = 60 * 60 * 24 * 180;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export async function POST() {
  try {
    const cookieStore = await cookies();
    const existingToken = cookieStore.get(COOKIE_NAME)?.value;

    const client = await clientPromise;
    const sessions = client.db().collection("chatSessions");

    if (existingToken) {
      const existingSession = await sessions.findOne({
        tokenHash: hashToken(existingToken),
        expiresAt: { $gt: new Date() },
      });

      if (existingSession) {
        const response = NextResponse.json({
          message: "Chat session ready",
          visitorId: existingSession.visitorId,
        });

        response.headers.set("Cache-Control", "no-store");
        return response;
      }
    }

    const visitorId = randomUUID();
    const token = randomBytes(32).toString("hex");
    const now = new Date();

    await sessions.insertOne({
      visitorId,
      tokenHash: hashToken(token),
      createdAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + SESSION_DURATION * 1000),
    });

    const response = NextResponse.json({
      message: "Chat session created",
      visitorId,
    });

    response.headers.set("Cache-Control", "no-store");

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_DURATION,
    });

    return response;
  } catch (error) {
    console.error("Chat session error:", error);

    return NextResponse.json(
      { message: "Could not start chat session" },
      { status: 500 },
    );
  }
}
