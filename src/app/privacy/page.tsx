export const metadata = { title: "Stacy · Privacy" };

export default function Privacy() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 20px", lineHeight: 1.7, height: "100vh", overflowY: "auto" }}>
      <h1 style={{ fontFamily: "var(--font-display)", letterSpacing: ".2em" }}>STACY — PRIVACY</h1>
      <p>Stacy is a private, single-user personal assistant. It is not offered to the public.</p>
      <h2>What it accesses</h2>
      <p>With the owner&apos;s permission, Stacy reads, labels and sends Gmail messages and reads and edits Google Calendar events of the
        accounts the owner connects, in order to summarise mail, reply on request and manage the owner&apos;s schedule.</p>
      <h2>Where data is stored</h2>
      <p>Notes, tasks, reminders, conversation transcripts and Google sign-in tokens are stored in the owner&apos;s private Supabase database.
        Voice and text are processed by Google Gemini to understand requests. Nothing is sold, shared or used for advertising.</p>
      <h2>Removing access</h2>
      <p>The owner can revoke Stacy&apos;s Google access at any time at myaccount.google.com/permissions, which stops all Gmail/Calendar access.</p>
      <p style={{ opacity: .6 }}>Contact: the owner of this deployment.</p>
    </main>
  );
}
