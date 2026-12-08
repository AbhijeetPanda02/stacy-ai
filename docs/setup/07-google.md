# 7. Gmail & Google Calendar (optional)

Stacy can check your inbox, read and reply to email, and see and add calendar events. She **always reads an email or invite back to you and waits for a clear "yes"** before sending.

This is the longest step, because Google requires you to register your own app. You only do it once.

## 1. Create a Google Cloud project

1. Open [console.cloud.google.com](https://console.cloud.google.com). You can reuse the project AI Studio created in step 2, or make a new one.
2. Go to **APIs & Services → Library** and enable:
   - **Gmail API**
   - **Google Calendar API**

## 2. Set up the consent screen

Open **Google Auth Platform** (in older consoles: **APIs & Services → OAuth consent screen**).

1. **Branding:** app name (e.g. "Stacy"), your email as support and developer contact.
2. **Audience:** choose **External**. Under **Test users**, add the Gmail addresses you'll connect.
3. **Data access → Add or remove scopes:** add
   - `https://www.googleapis.com/auth/gmail.modify` (read, label and send email)
   - `https://www.googleapis.com/auth/calendar.events` (read and create events)

## 3. Create the OAuth client

**Clients → Create client** (or **Credentials → Create credentials → OAuth client ID**):

- **Application type:** Web application
- **Authorized redirect URIs**, add both:
  ```
  http://localhost:3000/api/google/callback
  https://YOUR-APP.vercel.app/api/google/callback
  ```

Copy the client ID and secret:

```env
GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
```

Add them to Vercel too (**Project → Settings → Environment Variables**), then redeploy. If you use Telegram, run `scripts/deploy-supabase.mjs --functions-only` as well.

## 4. Connect your account

In the app, click **Connect Gmail** at the top, then sign in and allow access. Google shows *"Google hasn't verified this app"*. That's expected for a personal app you made yourself: click **Continue**.

You can connect more than one account (e.g. personal and work) and give each a nickname. Then say *"check my work email"*.

## Important: the 7-day sign-in limit

While your Google app's publishing status is **Testing**, Google expires its sign-in after **7 days**, and you'll have to reconnect. To stop that, go to **Audience → Publish app**. For an app only you use, you don't need Google's verification. You'll just keep seeing the "unverified app" warning when you connect.

**Check:** ask *"Do I have any new emails?"* and *"What's on my calendar tomorrow?"*

→ Next (optional): [8. Web search](08-web-search.md)
