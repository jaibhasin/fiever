# Connect Gmail (about 10 minutes, once)

Fiever reads your mail and saves drafts through your own private Google app. Nobody else can use it,
and Google doesn't need to review it while it's only for you.

1. Open **console.cloud.google.com** and sign in with the Gmail account Fiever should read.
2. At the top, click the project menu, then **New project**. Name it `Fiever` and click **Create**. Make sure it's selected.
3. Search for **Gmail API** in the top bar, open it and click **Enable**.
4. Open **Google Auth Platform** (search "OAuth consent screen" if you don't see it). Click **Get started**:
   - App name `Fiever`, your email as support email, **Next**.
   - Audience: **External**, **Next**. Contact email: yours. Agree and **Create**.
5. In **Audience**, under **Test users**, click **Add users** and add your own Gmail address. Only test users can sign in, so this keeps it private.
6. In **Data access**, click **Add or remove scopes** and tick:
   - `.../auth/gmail.readonly` (read mail)
   - `.../auth/gmail.compose` (write drafts)
   Click **Update**, then **Save**.
7. In **Clients**, click **Create client**. Application type: **Desktop app**, name `Fiever Mac`, **Create**.
8. Copy the **Client ID** and **Client secret** into the `.env` file at the top of the fiever folder:
   ```
   GOOGLE_CLIENT_ID=paste-the-client-id
   GOOGLE_CLIENT_SECRET=paste-the-client-secret
   ```
9. Restart Fiever and ask "any new mail from Priya?". Your browser opens Google's sign-in page. Pick your account. Google warns that the app isn't verified: click **Continue** (it's your own app), allow both permissions, and close the tab when it says Fiever is connected. Ask again.

**What Fiever can do:** search and read mail, and save drafts. It never sends; you send drafts from Gmail yourself.
The gmail.compose permission would let an app send mail, but Fiever's code has no send call.

**Where the sign-in is kept:** in your Mac's Keychain, under `app.fiever.google`. To disconnect, delete that item in Keychain Access, or remove Fiever at myaccount.google.com/permissions.

**Note:** while the app is in Google's "testing" mode, the sign-in lasts 7 days. After that the sign-in page opens again on the next mail question.
