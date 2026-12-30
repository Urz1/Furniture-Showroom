# The collections page (/collections)

The portfolio that stands on its own beside the story. It was /pieces; `next.config.ts`
redirects the old address. The story header links to it with a gold pill whose small round
photo turns through the collection covers (`src/ui/CollectionsLink.tsx`), so the link reads as
"there is furniture to see here", not as a bare menu word.

## What a visitor can do

- **Open any photo.** Every plate is a button. The viewer (`src/ui/pieces/Gallery.tsx`) is a
  full-screen `<dialog>`: swipe or the arrow keys turn through every photo on the page, a
  downward swipe, Escape or the phone's Back button closes it. Each photo has Save and
  "Ask about this", which opens the form about that photo's collection.
- **Keep a shortlist.** The heart on a photo saves it on the visitor's device (localStorage,
  `src/ui/pieces/shortlist.ts`); nothing leaves the device until they send the form. A
  "Saved · n" pill opens a tray to review, remove, clear, send or share.
  - **Send to Maika** opens the form on the "Book a visit" tab with the shortlist attached
    (thumbnails, and the photo ids in the `saved` field).
  - **Share** uses the phone's share sheet, or copies a link (`/collections?saved=a,b`). That
    link opens the tray for the person at home, with "Keep these".
- **Say what they want.** The form has three tabs: Ask a question, Book a visit (showroom, day
  from tomorrow to about a month out, morning / afternoon / evening) and Plan a project (room,
  timing). Only a question needs a message. The server checks every field
  (`src/app/contactSchema.ts`) and, while the endpoint is a stub, sends nothing.

## Photos

The photos are illustrative stock, and the page says so in the hero, the closing band and the
footer. The footer names no photographers, because Maika's own photos will replace them. Each
photo's source and licence stay recorded in the image manifest.

## For Maika to approve

All new wording is in `src/content/copy.ts` (`pieces.gallery`, `pieces.shortlist`,
`contact.intents`, `contact.visit`, `contact.project`). The visit tab asks for a preferred day
and time and promises only a reply to confirm; it books nothing. Connect the real form
destination before launch ([[FILL: contact destination]] in `src/app/actions.ts`).
