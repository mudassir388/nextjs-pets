import { NextResponse } from "next/server";

import clientPromise from "../../../lib/mongodb";
import { isChatAdmin } from "../../../lib/chat-auth";

export async function GET() {
  try {
    const admin = await isChatAdmin();

    if (!admin) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const client = await clientPromise;

    const conversations = await client
      .db()
      .collection("chatConversations")
      .find({})
      .sort({ updatedAt: -1 })
      .toArray();

    return NextResponse.json({
      conversations: conversations.map((conversation) => ({
        id: conversation._id.toString(),
        visitorId: conversation.visitorId,
        lastMessage: conversation.lastMessage || "",
        lastSender: conversation.lastSender || "",
        updatedAt: conversation.updatedAt,
        unreadByAdmin: conversation.unreadByAdmin || 0,
        unreadByVisitor: conversation.unreadByVisitor || 0,
      })),
    });
  } catch (error) {
    console.error("Admin conversations error:", error);

    return NextResponse.json(
      { message: "Could not load conversations" },
      { status: 500 },
    );
  }
}
