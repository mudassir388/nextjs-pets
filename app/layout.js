import "./globals.css";
import { Source_Sans_3 } from "next/font/google";
import Footer from "../lib/footer";
import ChatWidget from "./chat-widget";
import AdminChatNotification from "./admin-chat-notification";
import { cookies } from "next/headers";

const ss3 = Source_Sans_3({ subsets: ["latin"] });

export const metadata = {
  title: "Pet Adoption",
  description: "The best local pet adoption center.",
};

export default async function RootLayout({ children }) {
  const cookieStore = await cookies();
  const adminCookie = cookieStore.get("petadoption")?.value ?? "";

  const isAdmin =
    Boolean(process.env.SESSIONCOOKIEVALUE) &&
    adminCookie === process.env.SESSIONCOOKIEVALUE;

  return (
    <html lang="en">
      <body className={ss3.className}>
        {children}

        <Footer isAdmin={isAdmin} />

        {isAdmin ? <AdminChatNotification /> : <ChatWidget />}
      </body>
    </html>
  );
}
