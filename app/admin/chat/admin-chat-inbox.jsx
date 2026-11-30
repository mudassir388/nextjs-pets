
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Pusher from "pusher-js";

export default function AdminChatInbox() {
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Connecting...");

  const pusherRef = useRef(null);
  const messagesEndRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const response = await fetch("/chat/conversations", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Could not load conversations.");
      }

      const data = await response.json();
      setConversations(data.conversations || []);
    } catch (error) {
      console.error("Loading conversations failed:", error);
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const markAsRead = useCallback(async (conversationId) => {
    try {
      const response = await fetch("/chat/read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ conversationId }),
      });

      if (!response.ok) {
        throw new Error("Could not mark messages as read.");
      }

      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === conversationId
            ? { ...conversation, unreadByAdmin: 0 }
            : conversation
        )
      );
    } catch (error) {
      console.error("Marking messages as read failed:", error);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId) => {
    try {
      const response = await fetch(
        `/chat/messages?conversationId=${encodeURIComponent(conversationId)}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Could not load messages.");
      }

      const data = await response.json();
      setMessages(data.messages || []);
    } catch (error) {
      console.error("Loading chat messages failed:", error);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();

    const pusher = new Pusher(process.env.NEXT_PUBLIC_PUSHERKEY, {
      cluster: "ap2",
      channelAuthorization: {
        endpoint: "/pusher/auth",
        transport: "ajax",
      },
    });

    pusherRef.current = pusher;

    const adminChannel = pusher.subscribe("private-chat-ADMIN");

    pusher.connection.bind("connected", () => {
      setConnectionStatus("Connected");
    });

    pusher.connection.bind("disconnected", () => {
      setConnectionStatus("Disconnected");
    });

    pusher.connection.bind("error", () => {
      setConnectionStatus("Connection error");
    });

    adminChannel.bind("message", () => {
      loadConversations();
    });

    return () => {
      adminChannel.unbind_all();
      pusher.unsubscribe("private-chat-ADMIN");
      pusher.disconnect();
      pusherRef.current = null;
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedConversation || !pusherRef.current) {
      return;
    }

    const channelName = `private-chat-${selectedConversation.visitorId}`;
    const channel = pusherRef.current.subscribe(channelName);

    channel.bind("message", () => {
      loadMessages(selectedConversation.id);
      markAsRead(selectedConversation.id);
      loadConversations();
    });

    return () => {
      channel.unbind_all();
      pusherRef.current?.unsubscribe(channelName);
    };
  }, [
    selectedConversation,
    loadMessages,
    markAsRead,
    loadConversations,
  ]);

  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    loadMessages(selectedConversation.id);
    markAsRead(selectedConversation.id);
  }, [selectedConversation, loadMessages, markAsRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  async function handleSubmit(event) {
    event.preventDefault();

    const cleanMessage = message.trim();

    if (!cleanMessage || !selectedConversation || sending) {
      return;
    }

    setSending(true);

    try {
      const response = await fetch("/chat/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: cleanMessage,
          conversationId: selectedConversation.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Message could not be sent.");
      }

      setMessages((previous) => [
        ...previous,
        {
          id: data.data.id,
          text: data.data.message,
          sender: "admin",
          createdAt: data.data.createdAt,
        },
      ]);

      setMessage("");
      loadConversations();
    } catch (error) {
      console.error("Sending admin message failed:", error);
      alert(error.message || "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  function formatTime(date) {
    if (!date) return "";

    return new Date(date).toLocaleString([], {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  return (
    <section className="admin-chat-inbox">
      <div className="admin-chat-heading">
        <div>
          <h1>Chat Inbox</h1>
          <p>Manage private conversations with visitors.</p>
        </div>

        <span className="admin-chat-status">
          <span
            className={
              connectionStatus === "Connected"
                ? "admin-chat-status-dot connected"
                : "admin-chat-status-dot"
            }
          />
          {connectionStatus}
        </span>
      </div>

      <div className="admin-chat-layout">
        <aside className="admin-chat-sidebar">
          <h2>Conversations</h2>

          {loadingConversations ? (
            <p className="admin-chat-empty">Loading conversations...</p>
          ) : conversations.length === 0 ? (
            <p className="admin-chat-empty">
              No conversations yet.
            </p>
          ) : (
            <div className="admin-chat-conversation-list">
              {conversations.map((conversation) => (
                <button
                  type="button"
                  key={conversation.id}
                  className={`admin-chat-conversation ${
                    selectedConversation?.id === conversation.id
                      ? "selected"
                      : ""
                  }`}
                  onClick={() => setSelectedConversation(conversation)}
                >
                  <span className="admin-chat-visitor">
                    Visitor
                  </span>

                  <span className="admin-chat-preview">
                    {conversation.lastSender === "admin" ? "You: " : ""}
                    {conversation.lastMessage || "No messages yet"}
                  </span>

                  <span className="admin-chat-conversation-time">
                    {formatTime(conversation.updatedAt)}
                  </span>

                  {conversation.unreadByAdmin > 0 && (
                    <span className="admin-chat-unread">
                      {conversation.unreadByAdmin}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </aside>

        <div className="admin-chat-main">
          {!selectedConversation ? (
            <div className="admin-chat-placeholder">
              <h2>Select a conversation</h2>
              <p>
                Choose a visitor from the list to read and reply to
                their messages.
              </p>
            </div>
          ) : (
            <>
              <div className="admin-chat-main-heading">
                <h2>Visitor conversation</h2>
                <span>
                  {selectedConversation.visitorId.slice(0, 8)}
                </span>
              </div>

              <div className="admin-chat-messages" aria-live="polite">
                {loadingMessages ? (
                  <p className="admin-chat-empty">
                    Loading messages...
                  </p>
                ) : messages.length === 0 ? (
                  <p className="admin-chat-empty">
                    No messages in this conversation yet.
                  </p>
                ) : (
                  messages.map((item) => (
                    <div
                      key={item.id}
                      className={`admin-chat-message ${
                        item.sender === "admin"
                          ? "admin-message"
                          : "visitor-message"
                      }`}
                    >
                      <p>{item.text}</p>
                      <time>{formatTime(item.createdAt)}</time>
                    </div>
                  ))
                )}

                <div ref={messagesEndRef} />
              </div>

              <form
                className="admin-chat-compose"
                onSubmit={handleSubmit}
              >
                <input
                  type="text"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Type your reply..."
                  aria-label="Type your reply"
                  maxLength={2000}
                />

                <button
                  type="submit"
                  disabled={!message.trim() || sending}
                >
                  {sending ? "Sending..." : "Send"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
