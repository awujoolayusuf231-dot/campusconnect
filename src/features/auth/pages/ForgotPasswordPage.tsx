import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { PublicLayout } from "@/pages/public/PublicLayout";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        console.error("Could not request a CampusConnect password reset.", error.message);
        setErrorMessage("We couldn’t send the reset link. Check your connection and try again.");
        return;
      }
      setSent(true); // Keep the response identical for registered and unregistered addresses.
    } catch (error) {
      console.error("Password reset request failed.", error);
      setErrorMessage("We couldn’t send the reset link. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <PublicLayout>
      <section className="mx-auto max-w-md py-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-primary">Account recovery</p>
        <h1 className="mb-3 mt-2 text-3xl font-black tracking-tight text-fg">Reset your password</h1>
        <p className="mb-6 text-sm leading-6 text-muted">Enter the email address linked to your account and we’ll send a secure reset link.</p>
        {sent ? <p className="card" role="status">If that email is registered, a reset link is on its way. <Link className="font-semibold text-primary underline" to="/login">Back to login</Link></p> : (
          <form onSubmit={(e) => void submit(e)} className="card space-y-4">
            <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            {errorMessage && <p role="alert" className="err">{errorMessage}</p>}
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
            <p className="text-center text-sm text-muted"><Link className="font-semibold text-primary underline" to="/login">Back to login</Link></p>
          </form>)}
      </section>
    </PublicLayout>
  );
}
