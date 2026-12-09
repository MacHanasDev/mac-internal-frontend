"use client";

import { useEffect, useState } from "react";
import InternalShell from "@/components/InternalShell";
import { getProfile, listInternalUsers, type InternalUser, type UserProfile } from "@/lib/api";

export default function UsersPage() {
  const [user, setUser] = useState<UserProfile>();
  const [items, setItems] = useState<InternalUser[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getProfile().then(async (profile) => {
      if (!active) return;
      setUser(profile);
      if (profile.role === "SUPERADMIN") {
        const result = await listInternalUsers();
        if (active) setItems(result.items);
      }
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  if (!user) return <main className="main">{error ? <div role="alert">{error} <a href="/login">Sign in</a></div> : <p role="status">Loading users...</p>}</main>;
  return <InternalShell user={user} active="users">
    <header className="topbar"><div><h1>Users</h1><p className="muted">Mac Internal roles and access</p></div></header>
    {user.role !== "SUPERADMIN" ? <p role="alert">The user directory requires SuperAdmin access.</p> : error ?
      <p className="banner error" role="alert">{error}</p> : !items ? <p role="status">Loading users...</p> :
      <div className="table-wrap"><table>
        <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Access</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.email}>
          <td>{item.full_name || "-"}</td><td>{item.email}</td>
          <td>{item.role === "SUPERADMIN" ? "SuperAdmin" : item.role}</td>
          <td><span className={`status-pill ${item.status === "ACTIVE" ? "good" : ""}`}>{item.status}</span></td>
          <td>{item.access.join(", ") || "-"}</td>
        </tr>)}</tbody>
      </table>{!items.length && <p>No Mac Internal users found.</p>}</div>}
  </InternalShell>;
}
