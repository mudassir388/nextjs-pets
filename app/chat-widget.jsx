
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Pusher from "pusher-js";

export default function ChatWidget() {
  const [visitorId, setVisitorId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Connecting...");

  const pusherRef = useRef(null);
  const channelRef = useRef(null);
  const isOpenRef = useRef(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const markMessagesAsRead = useCallback(async () => {
    try {
      const response = await fetch("/chat/read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        throw new Error("Could not update read status.");
      }

      setUnreadCount(0);
    } catch (error) {
      console.error("Chat read status failed:", error);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let pusher;

    async function initializeChat() {
      try {
        const sessionResponse = await fetch("/chat/session", {
          method: "POST",
          cache: "no-store",
        });

        if (!sessionResponse.ok) {
          throw new Error("Could not start chat session.");
        }

        const sessionData = await sessionResponse.json();

        if (!active) return;

        setVisitorId(sessionData.visitorId);

        const historyResponse = await fetch("/chat/messages", {
          cache: "no-store",
        });

        if (!historyResponse.ok) {
          throw new Error("Could not load chat history.");
        }

        const historyData = await historyResponse.json();

        if (!active) return;

        setMessages(historyData.messages || []);

        // The API will provide the persisted unread count.
        setUnreadCount(
          historyData.conversation?.unreadByVisitor || 0
        );

        pusher = new Pusher(process.env.NEXT_PUBLIC_PUSHERKEY, {
          cluster: "ap2",
          channelAuthorization: {
            endpoint: "/pusher/auth",
            transport: "ajax",
          },
        });

        pusherRef.current = pusher;

        const channelName = `private-chat-${sessionData.visitorId}`;
        const channel = pusher.subscribe(channelName);

        channelRef.current = channel;

        pusher.connection.bind("connected", () => {
          if (active) setConnectionStatus("Connected");
        });

        pusher.connection.bind("disconnected", () => {
          if (active) setConnectionStatus("Disconnected");
        });

        pusher.connection.bind("error", () => {
          if (active) setConnectionStatus("Connection error");
        });

        channel.bind("message", (data) => {
          if (!active) return;

          setMessages((previous) => {
            if (previous.some((item) => item.id === data.id)) {
              return previous;
            }

            return [
              ...previous,
              {
                id: data.id,
                text: data.message,
                sender: data.sender,
                createdAt: data.createdAt,
              },
            ];
          });

          if (data.sender === "admin") {
            if (isOpenRef.current) {
              markMessagesAsRead();
            } else {
              setUnreadCount((previous) => previous + 1);
            }
          }
        });
      } catch (error) {
        console.error("Chat initialization failed:", error);

        if (active) {
          setConnectionStatus("Unable to connect");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    initializeChat();

    return () => {
      active = false;

      if (pusher) {
        if (channelRef.current) {
          channelRef.current.unbind_all();
        }

        pusher.disconnect();
      }

      pusherRef.current = null;
      channelRef.current = null;
    };
  }, [markMessagesAsRead]);

  useEffect(() => {
    if (isOpen) {
      markMessagesAsRead();
    }
  }, [isOpen, markMessagesAsRead]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }
  }, [messages, isOpen]);

  async function handleSubmit(event) {
    event.preventDefault();

    const cleanMessage = message.trim();

    if (!cleanMessage || sending || loading) return;

    setSending(true);

    try {
      const response = await fetch("/chat/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: cleanMessage,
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
          sender: "visitor",
          createdAt: data.data.createdAt,
        },
      ]);

      setMessage("");
    } catch (error) {
      console.error("Visitor message failed:", error);
      alert(error.message || "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  function formatTime(date) {
    if (!date) return "";

    return new Date(date).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <div className="visitor-chat-widget">
      {isOpen && (
        <section
          className="visitor-chat-window"
          aria-label="Chat with the adoption center"
        >
          <header className="visitor-chat-header">
            <div>
              <h2>Chat with us</h2>
              <span>{connectionStatus}</span>
            </div>

            <button
              type="button"
              className="visitor-chat-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
            >
              &times;
            </button>
          </header>

          <div className="visitor-chat-messages" aria-live="polite">
            {loading ? (
              <p className="visitor-chat-placeholder">
                Starting your chat...
              </p>
            ) : messages.length === 0 ? (
              <p className="visitor-chat-placeholder">
                Hello! How can we help you today?
              </p>
            ) : (
              messages.map((item) => (
                <div
                  key={item.id}
                  className={`visitor-chat-message ${
                    item.sender === "visitor"
                      ? "visitor-message"
                      : "admin-message"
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
            className="visitor-chat-compose"
            onSubmit={handleSubmit}
          >
            <input
              type="text"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Type your message..."
              aria-label="Type your message"
              maxLength={2000}
              disabled={loading}
            />

            <button
              type="submit"
              disabled={!message.trim() || sending || loading}
              aria-label="Send message"
            >
              {sending ? "..." : "Send"}
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="visitor-chat-launcher"
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label={isOpen ? "Close chat" : "Open chat"}
        aria-expanded={isOpen}
      >
        {isOpen ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
          </svg>
        )}

        {!isOpen && unreadCount > 0 && (
          <span className="visitor-chat-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}
