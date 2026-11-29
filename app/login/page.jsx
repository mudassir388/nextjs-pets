
"use client";

import Link from "next/link";
import axios from "axios";

export default function Login() {
  async function handleSubmit(e) {
    e.preventDefault();

    try {
      const loginTest = await axios.post("/login-action", {
        username: e.target.username.value,
        password: e.target.password.value,
      });

      console.log(loginTest.data.message);

      if (loginTest.data.message === "Success") {
        window.location.assign("/admin");
      }
    } catch (error) {
      console.error("Login failed:", error);
    }
  }

  return (
    <div className="page-section">
      <div className="page-section-inner">
        <a href="/" className="small-link">
          &laquo; Back to homepage
        </a>

        <h1 className="page-section-title mb-big">
          You need to login first.
        </h1>

        <form onSubmit={handleSubmit}>
          <input
            autoFocus
            autoComplete="off"
            className="form-field"
            type="text"
            name="username"
            placeholder="Username"
          />

          <input
            className="form-field"
            name="password"
            type="password"
            placeholder="Password"
          />

          <button className="our-btn">Login</button>
        </form>
      </div>
    </div>
  );
}
