
import Link from "next/link";
import AdminChatInbox from "./admin-chat-inbox";

export const metadata = {
  title: "Chat Inbox | Pet Adoption",
};

export default function AdminChatPage() {
  return (
    <div className="page-section">
      <div className="page-section-inner">
        <Link href="/admin" className="small-link">
          &laquo; Back to Admin Dashboard
        </Link>

        <AdminChatInbox />
      </div>
    </div>
  );
}
