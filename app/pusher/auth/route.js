import { NextResponse } from "next/server";
import Pusher from "pusher";

import clientPromise from "../../../lib/mongodb";
import { getVisitorSession, isChatAdmin } from "../../../lib/chat-auth";

const pusher = new Pusher({
  appId: process.env.PUSHERID,
  key: process.env.PUSHERKEY,
  secret: process.env.PUSHERSECRET,
  cluster: process.env.PUSHERCLUSTER,
  useTLS: true,
});

export async function POST(request) {
  try {
    const formData = await request.formData();

    const socketId = formData.get("socket_id");
    const channelName = formData.get("channel_name");

    if (
      typeof socketId !== "string" ||
      typeof channelName !== "string" ||
      !/^\d+\.\d+$/.test(socketId)
    ) {
      return NextResponse.json(
        { message: "Invalid authorization request" },
        { status: 400 },
      );
    }

    const admin = await isChatAdmin();

    if (admin) {
      if (channelName === "private-chat-ADMIN") {
        return NextResponse.json(
          pusher.authorizeChannel(socketId, channelName),
        );
      }

      if (!channelName.startsWith("private-chat-")) {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
      }

      const visitorId = channelName.slice("private-chat-".length);

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          visitorId,
        )
      ) {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
      }

      const client = await clientPromise;

      const conversation = await client
        .db()
        .collection("chatConversations")
        .findOne({ visitorId });

      if (!conversation) {
        return NextResponse.json(
          { message: "Conversation not found" },
          { status: 403 },
        );
      }

      return NextResponse.json(pusher.authorizeChannel(socketId, channelName));
    }

    const visitor = await getVisitorSession();

    if (!visitor) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const expectedChannel = `private-chat-${visitor.visitorId}`;

    if (channelName !== expectedChannel) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json(pusher.authorizeChannel(socketId, channelName));
  } catch (error) {
    console.error("Pusher authorization error:", error);

    return NextResponse.json(
      { message: "Authorization failed" },
      { status: 500 },
    );
  }
}
