import { ENTITY, PRIVACY_UPDATED, type LegalDoc } from "./shared";

export const privacyDoc: LegalDoc = {
  title: "Privacy",
  updated: PRIVACY_UPDATED,
  intro: [
    {
      kind: "p",
      text: `The 99 is a small app for Commander players, run by ${ENTITY}. This page says what it keeps about you, who else touches it, and how to make it all go away.`,
    },
  ],
  sections: [
    {
      id: "what-the-99-keeps",
      title: "What The 99 keeps",
      blocks: [
        { kind: "p", lead: "Your account.", text: "Sign-in is handled by Clerk, so your email, name, and password live with them. The 99 keeps your Clerk account ID and builds everything else around it. Your first name becomes your display name for friends: at sign-up if you join through an invite, and otherwise when you first use Friends. You can change it." },
        { kind: "p", lead: "Your Collection.", text: "When you upload a CSV or paste a list, we keep the cards it matched: each card, how many, which printing, its finish, and condition. For each upload we also keep its filename, a few totals, and any lines we couldn’t match, so you can fix them. The file itself isn’t stored. Every later change to your Collection is kept as history for 90 days, so you can undo it within that time." },
        { kind: "p", lead: "Your decks.", text: "Lists, versions, proxies, locks, folders, and notes, plus what you write about a deck: its intent, your notes, and the notes on games you log." },
        { kind: "p", lead: "Your games.", text: "When you log a game with a friend, your record keeps their display name and deck name as they were that day, so your history still reads right if they rename things later." },
        { kind: "p", lead: "Smart tools.", text: "The Overview, Suggested changes, Help me choose, and the other tools that use a credit keep what they produced, so you can read it again. Each run also records which tool ran, how many tokens it used, and what it cost." },
        { kind: "p", lead: "Wishlist, friends, and pods.", text: "The cards you want and how many. If you turn it on in Settings, that includes the cards Shopping lists for your decks and which deck needs each. Who you’re friends with; your pods and what you share in them." },
        { kind: "p", lead: "Credits and purchases.", text: "Your credit balance and where each credit came from. For a purchase we keep Stripe’s IDs, the amount, the tax, the currency, the billing country, and the status. Your card number never reaches The 99: you type it into Stripe’s checkout." },
        { kind: "p", lead: "Invites.", text: `When you invite someone by email, we hold their address only while the invite is waiting. An invite is valid for up to 7 days, and we erase the address once the invite is resolved or has expired. If that cleanup is delayed, the next sweep does it.` },
        { kind: "p", lead: "Flyer sign-ups.", text: `If you start a sign-up from a flyer, we hold the email you type for 10 minutes while you finish, or up to an hour once you have entered the emailed code, and keep a code in a cookie in your browser to match it to you. Finishing the sign-up erases the email from our records. If you don’t finish, the hourly cleanup erases it after the hold ends, so it can sit for up to about two hours. Clerk holds the address as an invitation until that cleanup cancels it. To stop abuse, the sign-up form counts visits per visitor, keyed to a scrambled form of your network address plus the day, never the address itself. Scrambled is not anonymous: someone holding a list of addresses could match them. The count is cleared out as later visits are counted.` },
        { kind: "p", lead: "Launch list.", text: `If you ask to hear when The 99 launches, we keep your email, which flyer you came from if you used one, and when you signed up. We email you once, at launch, and delete all three 30 days after the launch date. Its form is counted the same way as the sign-up form.` },
        { kind: "p", lead: "Reports and check-ins.", text: `When you send a problem report or answer a check-in, we keep what you wrote, the page you were on (its path only, never a link token), a short line naming your browser and system, and the error’s reference if one was shown. If you’re signed in, we also keep your account ID, and your report or answer stays until you delete your account, which erases it. A report sent without an account has no account ID, and we delete it after 90 days. To stop abuse, the report form counts reports per visitor the same way as the sign-up form. Only the person running The 99 reads reports and\u00a0check-ins.` },
        { kind: "p", lead: "Card scanning.", text: "The scanner turns what your camera sees into a short list of numbers on your phone, and only those numbers are sent to match the card. No photo leaves your device." },
        { kind: "p", lead: "Small things.", text: "Your theme and a few view choices (grid or list, a sort) are kept in cookies and your browser’s storage. Which About entries you’ve seen is kept with your account, so clearing your browser doesn’t reset it. Recent card searches are kept on your device and cleared when you sign out. Cards you’ve added but not saved yet are kept on your device too, and cleared when you save or discard them, or sign out. If you come through one of our links, a cookie remembers which one for 30 days, and the visit is counted the same way as the sign-up form. If you create an account, we keep that link’s name with it. The 99 has no advertising trackers." },
      ],
    },
    {
      id: "who-else-handles-it",
      title: "Who else handles it",
      blocks: [
        { kind: "p", text: "The 99 runs on a handful of services. Each gets only what its job needs:" },
        {
          kind: "list",
          items: [
            { lead: "Clerk:", text: "sign-in, your account page, and the sign-in and password-reset emails. Clerk may load its bot check from Cloudflare." },
            { lead: "Neon:", text: "the database where everything above is stored." },
            { lead: "Vercel:", text: "hosting, and the server logs." },
            { lead: "Stripe:", text: "checkout, tax, and receipts. Stripe gets your email and your account ID when you buy, plus the billing address you enter at checkout." },
            { lead: "Resend:", text: "sends the emails The 99 sends itself: sign-up codes, invites, the launch email, and problem reports." },
            { lead: "PostHog (US Cloud):", text: "usage analytics. It records the pages you open, when you leave them, and what you click: the page element and its label, never what you type. Names that belong to other people, like friends, pods, and their decks, are kept out of the click record. Each event is tagged with your account ID and the version of the app. It records no session replays and gets no email. It sends nothing if your browser sends Do Not Track. Like any site, it sees your IP address when your browser sends these." },
            { lead: "Sentry:", text: "error reports. When something breaks, Sentry gets the kind of error and where in the code it happened, the page address without its query, and a short trail of your page changes and clicks without their text. It gets no names, emails, or deck or card text, and of an error’s message only its error words, never anything a player typed. It also gets performance traces, logs, web vitals, and session counts, with no names, emails, cookies, or request contents." },
            { lead: "Anthropic:", text: "the AI model behind the smart tools. A run sends the deck or the cards it is about, your game records where the tool reads them, and the words you typed for it (a deck’s intent, a run’s notes). It sends no account ID, email, or name." },
            { lead: "Scryfall:", text: "card images load straight from Scryfall into your browser, so Scryfall sees your IP address, like any site serving an image." },
            { lead: "jsDelivr and Hugging Face:", text: "the card scanner downloads its software and models from these when you start the camera." },
          ],
        },
        { kind: "p", text: "Card prices come from Mana Pool, TCGplayer (through Scryfall), and Card Kingdom, combos from Commander Spellbook, and deck data from EDHREC and MTGJSON. The 99 reads those on its own servers. Mana Pool, TCGplayer, Card Kingdom, and Commander Spellbook only hear from you when you press a link to their sites." },
      ],
    },
    {
      id: "what-friends-see",
      title: "What friends see",
      blocks: [
        { kind: "p", text: "Friends are added only by an invite link or QR code. There’s no search and no directory. While an invite link is open, whoever holds it sees your display name and your commander." },
        { kind: "p", text: "A friend sees your display name and the commander you picked as your face. They also see:" },
        {
          kind: "list",
          items: [
            { text: "your spares, if you share them with that friend or with a pod you’re both in;" },
            { text: "your wishlist: the card and how many you want, never which deck needs it;" },
            { text: "a deck’s name and commanders, so you can seat it at a game." },
          ],
        },
        { kind: "p", text: "Your email and your Collection’s counts stay yours." },
      ],
    },
    {
      id: "admins",
      title: "Admins",
      blocks: [{ kind: "p", text: "Admins can see account emails for support and access, and each view is logged." }],
    },
    {
      id: "deleting-your-account",
      title: "Deleting your account",
      blocks: [
        { kind: "p", text: "Delete your account in Settings, under Account. If that doesn’t work, email {email} and we’ll delete the account. It happens at once and can’t be undone. Within minutes, The 99 deletes everything it keeps about you, with a final pass within a day: your Collection, decks, games, notes, wishlist, friendships, invites, tool results, credits, and preferences. Your Stripe customer record is deleted too, which ends a plan, and any unspent credits go with the account." },
        { kind: "p", text: "A few things stay, without your account attached:" },
        {
          kind: "list",
          items: [
            { text: "purchase records (amount, tax, country), because tax and dispute records have to outlive an account;" },
            { text: "a one-way scrambled form of your account ID and the date it was deleted, so a deletion can’t be undone by accident;" },
            { text: "a one-way scrambled form of your sign-up email address, so the welcome credits go out once per address;" },
            { text: "your name and deck name in friends’ game logs, as they were the day they logged the game." },
          ],
        },
      ],
    },
    {
      id: "getting-a-copy",
      title: "Getting a copy",
      blocks: [{ kind: "p", text: "Want a copy of what The 99 keeps about you? Email {email} and we’ll send it." }],
    },
    {
      id: "age",
      title: "Age",
      blocks: [{ kind: "p", text: "You need to be 18 or older to use The 99." }],
    },
    {
      id: "questions",
      title: "Questions",
      blocks: [{ kind: "p", text: "Email {email}." }],
    },
  ],
};
