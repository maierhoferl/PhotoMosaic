# Mail about new comments

**Intent:** The owner hears about each new rating or comment and can publish or delete it straight from the mail, instead of having to remember `review.mjs`.

**Goals**
- One plain-text mail per new comment, with stars, name, text and a link.
- The link opens a page of the Worker with the buttons "Veröffentlichen" and "Löschen".

**Non-goals:** Mails to the people who comment (their address is never asked for), a list of all comments, a login.

**Constraints**
- Opening the link changes nothing, because mail programs open links by themselves. Only the buttons do.
- The link is signed for its one comment (HMAC-SHA256 with the secret `REVIEW_KEY`). Without the secret the page is closed.
- A failed mail never loses a comment.
- The owner's address is a secret, because the repository is public.

**Approaches**
1. Cloudflare Email Service with the owner's domain. **Chosen:** no further account, key or company that sees the comments.
2. Resend: works without a domain, but adds an account, a key and another company.
3. Mail only, still approving with `review.mjs`: less code, but needs a computer with a terminal.
