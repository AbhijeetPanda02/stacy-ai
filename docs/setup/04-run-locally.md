# 4. Run it locally

## Lock the app

Stacy has access to your notes and, later, your email, so she sits behind a password. Add two more lines to `.env.local`:

```env
APP_PASSWORD=pick-a-strong-password           # at least 8 characters
SESSION_SECRET=paste-64-random-characters     # at least 32 characters
```

To generate a good `SESSION_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Start it

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), enter your `APP_PASSWORD`, allow the microphone, and press **Talk to Stacy**.

The first time, the browser downloads a ~40 MB offline speech model. Stacy uses it to listen for your stop words ("wait", "stop", her name) so that background voices can't interrupt her. After that it's cached.

## Try these

- *"Remember that my favourite food is biryani."* Then later: *"What's my favourite food?"*
- *"Add 'buy groceries' to today's pad."*
- *"Remind me in 2 minutes to stretch."*
- *"Note: the wifi password for the office is on the fridge."* Then: *"Find my note about wifi."*

Tasks and notes appear on the panels as she saves them. Press the **heart** button to [teach her about you and your people](../memory.md).

**Check:** she answers by voice, and a saved note shows up in the **Notes** panel. If something fails, see [Troubleshooting](../troubleshooting.md).

→ Next: [5. Deploy to Vercel](05-deploy-vercel.md)
