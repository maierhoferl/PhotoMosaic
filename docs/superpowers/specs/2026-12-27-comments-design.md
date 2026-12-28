# Ratings and comments

**Intent:** Encourage people to rate PhotoMosaic and tell what they built, and let everybody browse the answers.

**Goals**
- After saving a mosaic, a link asks "What did you build?". A second link sits in the header.
- A page of its own, `comments/`, in all 11 languages: 1 to 5 stars, comment, nickname, then the average and all comments, newest first.
- Comments appear only after the owner has approved them.

**Non-goals:** Pictures, replies, likes, accounts, e-mail addresses.

**Constraints:** The app promises that nothing is uploaded and blocks every connection. That stays: only `comments/` may talk to the Worker, and the links open a new tab so the mosaic stays open.

**Approaches**
1. Page of its own, Cloudflare Worker and D1. **Chosen.**
2. Form inside the app: handier, but the app would have to allow connections.
3. GitHub Discussions: needs an account and is not stored with the owner.

**Stored:** nickname, stars, comment, language, date, approved or not. The IP address only serves the rate limit and is not written to the database.

**Against abuse:** approval by hand (`node comments-api/review.mjs`), rate limit, length limits, a hidden decoy field, comments are only ever shown as plain text.
