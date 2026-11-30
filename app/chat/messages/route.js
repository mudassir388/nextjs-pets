import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import Pusher from "pusher";
import sanitizeHtml from "sanitize-html";

import clientPromise from "../../../lib/mongodb";
import { getVisitorSession, isChatAdmin } from "../../../lib/chat-auth";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY = 100;

const sanitizeOptions = {
  allowedTags: [],
  allowedAttributes: {},
};

function getPusher() {
  return new Pusher({
    appId: process.env.PUSHERID,
    key: process.env.PUSHERKEY,
    secret: process.env.PUSHERSECRET,
    cluster: process.env.PUSHERCLUSTER,
    useTLS: true,
  });
}

function errorResponse(message, status) {
  return NextResponse.json({ message }, { status });
}

export async function GET(request) {
  try {
    const admin = await isChatAdmin();
    const visitor = admin ? null : await getVisitorSession();

    if (!admin && !visitor) {
      return errorResponse("Unauthorized", 401);
    }

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    const client = await clientPromise;
    const db = client.db();

    let conversation;

    if (admin) {
      if (!conversationId || !ObjectId.isValid(conversationId)) {
        return errorResponse("Valid conversation ID required", 400);
      }

      conversation = await db.collection("chatConversations").findOne({
        _id: new ObjectId(conversationId),
      });
    } else {
      conversation = await db.collection("chatConversations").findOne({
        visitorId: visitor.visitorId,
      });
    }

    if (!conversation) {
      return NextResponse.json({
        conversation: null,
        messages: [],
      });
    }

    const messages = await db
      .collection("chatMessages")
      .find({ conversationId: conversation._id })
      .sort({ createdAt: -1 })
      .limit(MAX_HISTORY)
      .toArray();

    messages.reverse();

    return NextResponse.json({
      conversation: {
        id: conversation._id.toString(),
        unreadByVisitor: conversation.unreadByVisitor || 0,
        unreadByAdmin: conversation.unreadByAdmin || 0,
      },
      messages: messages.map((message) => ({
        id: message._id.toString(),
        text: message.text,
        sender: message.sender,
        createdAt: message.createdAt,
      })),
    });
  } catch (error) {
    console.error("Chat history error:", error);
    return errorResponse("Could not load chat history", 500);
  }
}

export async function POST(request) {
  try {
    const admin = await isChatAdmin();
    const visitor = admin ? null : await getVisitorSession();

    if (!admin && !visitor) {
      return errorResponse("Unauthorized", 401);
    }

    const incoming = await request.json();

    if (
      typeof incoming.message !== "string" ||
      incoming.message.trim().length === 0
    ) {
      return errorResponse("Message cannot be empty", 400);
    }

    if (incoming.message.length > MAX_MESSAGE_LENGTH) {
      return errorResponse("Message is too long", 400);
    }

    const cleanMessage = sanitizeHtml(
      incoming.message.trim(),
      sanitizeOptions,
    ).trim();

    if (!cleanMessage) {
      return errorResponse("Message cannot be empty", 400);
    }

    const client = await clientPromise;
    const db = client.db();

    let conversation;

    if (admin) {
      if (
        typeof incoming.conversationId !== "string" ||
        !ObjectId.isValid(incoming.conversationId)
      ) {
        return errorResponse("Valid conversation ID required", 400);
      }

      conversation = await db.collection("chatConversations").findOne({
        _id: new ObjectId(incoming.conversationId),
      });

      if (!conversation) {
        return errorResponse("Conversation not found", 404);
      }
    } else {
      conversation = await db.collection("chatConversations").findOne({
        visitorId: visitor.visitorId,
      });

      if (!conversation) {
        const now = new Date();

        const result = await db.collection("chatConversations").insertOne({
          visitorId: visitor.visitorId,
          createdAt: now,
          updatedAt: now,
          lastMessage: cleanMessage,
          lastSender: "visitor",
          unreadByAdmin: 0,
          unreadByVisitor: 0,
        });

        conversation = await db.collection("chatConversations").findOne({
          _id: result.insertedId,
        });

        if (!conversation) {
          return errorResponse("Could not create conversation", 500);
        }
      }
    }

    const sender = admin ? "admin" : "visitor";
    const now = new Date();

    const messageRecord = {
      conversationId: conversation._id,
      sender,
      text: cleanMessage,
      createdAt: now,
    };

    const result = await db.collection("chatMessages").insertOne(messageRecord);

    await db.collection("chatConversations").updateOne(
      { _id: conversation._id },
      {
        $set: {
          updatedAt: now,
          lastMessage: cleanMessage,
          lastSender: sender,
        },
        $inc:
          sender === "visitor" ? { unreadByAdmin: 1 } : { unreadByVisitor: 1 },
      },
    );

    const payload = {
      id: result.insertedId.toString(),
      conversationId: conversation._id.toString(),
      message: cleanMessage,
      sender,
      createdAt: now,
    };

    const pusher = getPusher();

    if (admin) {
      await pusher.trigger(
        `private-chat-${conversation.visitorId}`,
        "message",
        payload,
      );
    } else {
      await pusher.trigger("private-chat-ADMIN", "message", payload);
    }

    return NextResponse.json(
      {
        message: "Message sent",
        data: payload,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Chat message error:", error);
    return errorResponse("Could not send message", 500);
  }
}
