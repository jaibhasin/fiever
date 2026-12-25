# The download

How Fiever becomes a file that anyone with a supported Mac can download, open and use with their own keys.

It needs a Mac with Apple silicon and macOS 26 or newer. Nothing else: no Xcode, no Node, no code.

## What stopped the old app from running on another Mac

`scripts/make-app.sh` builds an app for the Mac it runs on. On anyone else's Mac:

| What was wrong | What the download does |
|---|---|
| It started the Node installed on the builder's Mac, by its path | Carries Node itself, straight from nodejs.org and checked against its published fingerprint |
| It pointed at the builder's `.env` file | Knows no `.env`. Keys come from the first run and are kept in the Keychain |
| The helper was 10,000 small files, 83 MB | One file of 4 MB, so it copies fast and macOS checks it fast |
| It was signed for development, or not at all | Ready for Apple's Developer ID and check, once there is a certificate (below) |
| A new user met three macOS pop-ups at once, over the Settings window | Four calm pages: welcome, two keys, three permissions, and what to hold |
| Opened from Downloads or the disk image, it would lose its place | Offers to move itself to Applications |
| On a Mac without Apple's developer tools, a coding subagent opened an "install" window and failed | It says in one sentence what to install |

## Building it

```bash
packaging/make-dmg.sh           # the newest commit on GitHub's main
packaging/make-dmg.sh --here    # the last commit on the branch you are on
```

The result is `build/Fiever.dmg`, which Git ignores. The script always works on a clean copy of a commit, so a `.env` file,
a key or unsaved work can't get in, and it stops if it finds one anyway. It needs Xcode, Node and Python 3.11.

GitHub builds the same file for every change on `main` (**Actions > Download**), then opens it on a second, clean Mac
without Node or the code, and clicks through the first pages. In a public repository, anyone signed in to GitHub can
download a run's files, and people should get Fiever from its website. So a run on `main` removes its disk image once it has
been tried.

For a trial copy, open **Actions > Download > Run workflow**. That run keeps the disk image for 7 days, and so does a pull
request that changes the packaging or the first run.

Everything about packaging is in `packaging/` and `.github/workflows/download.yml`, so it can move to another repository.

## Fiever and Fiever Trial

Without a certificate the script makes **Fiever Trial**: the same app, with an ID, a folder and keys of its own. macOS ties
permissions and saved keys to an app's ID and signature, so two differently signed apps with one ID would keep
taking them from each other. A trial copy leaves the real app alone. Quit the real one while you try it, because both
listen for the same keys.

## What people see when they open it

**Without the certificate (today).** macOS says that Apple couldn't check the app for malware, and offers only
**Done** and **Move to Trash**. To open it anyway, they go to **System Settings > Privacy & Security**, scroll down, click
**Open Anyway** and confirm. Many people will stop there, so this is for friends and testing.

There is a second cost. macOS knows an unsigned app only by its exact contents. So after every update, it asks for all
permissions again and asks before Fiever may read its own keys.

**With the certificate and Apple's check.** One ordinary question, "Fiever is an app downloaded from the internet. Are you
sure you want to open it?", and **Open**. Permissions and keys survive updates.

## Turning on the certificate

Only the owner of the Apple account can do this. Nothing in the code changes: the script finds both by itself.

1. **Join the Apple Developer Program.** It is 99 US dollars a year, shown in local currency. In India it works only through
   the **Apple Developer** app from the App Store: **Account > Enroll Now**. Your legal name becomes the name macOS shows.
2. **Make the certificate** on the Mac that builds: **Xcode > Settings > Accounts**, pick the team, **Manage Certificates**,
   then **+** and **Developer ID Application**.
3. **Let the script ask Apple for its check.** At [account.apple.com](https://account.apple.com), under **App-Specific
   Passwords**, make one called `fiever`. Then run this once and type what it asks for. It is kept in your Keychain, under the
   name the script looks for.

   ```bash
   xcrun notarytool store-credentials fiever-notary
   ```

Then `packaging/make-dmg.sh` makes the real **Fiever**, sends it to Apple, waits for the answer and attaches it.

GitHub's own build stays a trial copy. Signing there would mean keeping the certificate in GitHub's secrets, which isn't worth it
while one person makes the releases.

## What people share

Fiever can ask people for their email, and then shares their chats and how they use it
([what exactly](privacy.md#what-you-share-with-the-developer)). It asks only if it was built with a key:

1. Make a free account at [eu.posthog.com](https://eu.posthog.com), so everything stays in the EU, and one project called Fiever.
2. In **Settings > Project > Privacy**, check that **IP data capture** is off. `docs/privacy.md` promises that.
3. Put the project key, which starts with `phc_`, on a line of its own in `packaging/usage-key`, and commit it. This kind of key can
   only add data, so it may be public. Never put a `phx_` key there: it can read everything.

`packaging/make-dmg.sh` and `scripts/make-app.sh` put it in the app, so people who clone the repository are asked too. To try things
without mixing them into the real data, put the key of another project in your `.env` as `FIEVER_USAGE_KEY`. It goes first.

[usage.md](usage.md) lists the dashboards to make, and the question each one answers.

## A new version

1. Raise `CFBundleShortVersionString` in `app/Info.plist`, such as 0.1.0 to 0.2.0. The number in brackets, the build
   number, goes up by itself with every commit.
2. Merge, then run `packaging/make-dmg.sh`.
3. Put the new `Fiever.dmg` where people download it.

People open the new disk image and either drag Fiever to Applications or just open it: it offers to replace the old one, which goes to
the Trash. If you build with `FIEVER_SITE=https://…`, the menu bar icon has **Get the Newest Version…**, which opens that page.
Fiever never looks for updates by itself yet.

## When something goes wrong for someone

- **Report a Problem…** in the menu shows `helper.log` in Finder and opens a new GitHub issue with the version and the macOS version
  filled in. Nothing is sent until they post it.
- If the app crashed, macOS keeps the reason in **Console > Crash Reports**, under Fiever. They can attach that file.
- To read it, use the `for-reading-crash-reports` file from the GitHub run of the same commit, or `build/download/Fiever.dSYM`.
- No internet: a key can't be checked, so it is saved and marked "Couldn't check". A wrong key is refused and never saved.
- A key that works but has no credit: Fiever says that the account is out of credit.

## Removing Fiever

1. Quit Fiever from its menu bar icon and drag it from Applications to the Trash.
2. In Finder, choose **Go > Go to Folder** and delete these:
   - `~/Library/Application Support/Fiever` (memory, conversations and subagents' work)
   - `~/Library/Logs/Fiever`
   - `~/Library/Preferences/app.fiever.mac.plist`
3. In **Keychain Access**, search for `app.fiever` and delete what it finds.
4. In **System Settings > Privacy & Security**, take Fiever out of Accessibility and Screen Recording with the minus button.

A trial copy uses `Fiever Trial` and `app.fiever.mac.trial` instead.

## Not in the first version

- **Updates by themselves.** Sparkle is the usual way. It needs a certificate and a page that lists the versions.
- **Gmail.** It needs a Google app of one's own, or Google's review of Fiever, so the download leaves it out.
- **Claude Code or Codex.** Coding subagents use them if they are there. Without them, they use the AI chosen in Settings.
- **Intel Macs** and older versions of macOS.
