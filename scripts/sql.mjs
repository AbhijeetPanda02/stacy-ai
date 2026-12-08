// Run a SQL query on the Stacy project via the Management API. Usage: node --env-file=.env.local scripts/sql.mjs "select 1"
const E = process.env;
const ref = new URL(E.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST", headers: { Authorization: `Bearer ${E.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: process.argv.slice(2).join(" ") }),
});
console.log(r.status, JSON.stringify(await r.json(), null, 1));
