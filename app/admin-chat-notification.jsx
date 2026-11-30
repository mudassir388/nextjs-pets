
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Pusher from "pusher-js";

export default function AdminChatNotification() {
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnreadCount = useCallback(async () => {
    try {
      const response = await fetch("/chat/conversations", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Could not load unread messages.");
      }

      const data = await response.json();

      const total = (data.conversations || []).reduce(
        (sum, conversation) =>
          sum + (conversation.unreadByAdmin || 0),
        0
      );

      setUnreadCount(total);
    } catch (error) {
      console.error("Admin unread count failed:", error);
    }
  }, []);

  useEffect(() => {
    loadUnreadCount();

    const pusher = new Pusher(
      process.env.NEXT_PUBLIC_PUSHERKEY,
      {
        cluster: "ap2",
        channelAuthorization: {
          endpoint: "/pusher/auth",
          transport: "ajax",
        },
      }
    );

    const channel = pusher.subscribe("private-chat-ADMIN");

    channel.bind("message", () => {
      loadUnreadCount();
    });

    channel.bind("conversation-read", () => {
      loadUnreadCount();
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe("private-chat-ADMIN");
      pusher.disconnect();
    };
  }, [loadUnreadCount]);

  return (
    <Link
      href="/admin/chat"
      className="admin-chat-notification"
      aria-label={`Open chat inbox. ${unreadCount} unread messages`}
      title="Open Chat Inbox"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
      </svg>

      {unreadCount > 0 && (
        <span className="admin-chat-notification-badge">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
