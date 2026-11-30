import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import Pusher from "pusher";

import clientPromise from "../../../lib/mongodb";
import { getVisitorSession, isChatAdmin } from "../../../lib/chat-auth";

function getPusher() {
  return new Pusher({
    appId: process.env.PUSHERID,
    key: process.env.PUSHERKEY,
    secret: process.env.PUSHERSECRET,
    cluster: process.env.PUSHERCLUSTER,
    useTLS: true,
  });
}

export async function POST(request) {
  try {
    const admin = await isChatAdmin();
    const visitor = admin ? null : await getVisitorSession();

    if (!admin && !visitor) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const incoming = await request.json();

    const client = await clientPromise;
    const conversations = client.db().collection("chatConversations");

    let conversation;

    if (admin) {
      if (
        typeof incoming.conversationId !== "string" ||
        !ObjectId.isValid(incoming.conversationId)
      ) {
        return NextResponse.json(
          { message: "Valid conversation ID required" },
          { status: 400 },
        );
      }

      conversation = await conversations.findOne({
        _id: new ObjectId(incoming.conversationId),
      });
    } else {
      conversation = await conversations.findOne({
        visitorId: visitor.visitorId,
      });
    }

    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 },
      );
    }

    const unreadField = admin ? "unreadByAdmin" : "unreadByVisitor";

    await conversations.updateOne(
      { _id: conversation._id },
      {
        $set: {
          [unreadField]: 0,
        },
      },
    );

    // Notify the admin's floating notification that
    // unread counts have changed.
    if (admin) {
      try {
        const pusher = getPusher();

        await pusher.trigger("private-chat-ADMIN", "conversation-read", {
          conversationId: conversation._id.toString(),
        });
      } catch (pusherError) {
        console.error("Admin read notification failed:", pusherError);
      }
    }

    return NextResponse.json({
      message: "Messages marked as read",
    });
  } catch (error) {
    console.error("Chat read-status error:", error);

    return NextResponse.json(
      { message: "Could not update read status" },
      { status: 500 },
    );
  }
}
