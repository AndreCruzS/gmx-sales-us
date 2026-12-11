# Display Walls: a chat for each project

Date: 2026-12-11. Asked by Alex Mattos and Gabriela (videos of 10 Dec), settled with Andre on 11 Dec.

## Intent

The people on a Display Walls project talk to each other all day, today on WhatsApp. They want that
talk inside the project, whatever step it is on: one chat per project, opened from a chat icon, in a
panel that slides in from the right, used like WhatsApp. It is casual talk.

The Comments box stays as it is. Andre: Comments are for the pointed, formal remark; the chat is the
casual flow. They are two things with two stores.

## Goals (delivery 1, this document)

1. A chat icon on the project page, with the number of messages I have not read.
2. A panel from the right (phone: the whole screen) with the conversation: my messages on the right,
   the others' on the left with name and time, grouped when the same person writes again within two
   minutes, a line between days.
3. Messages arrive live, without reloading. "Alex is typing…" while somebody writes.
4. `@` calls a person, with the same picker Comments has.
5. Reactions: six quick emoji on any message; pressing mine again takes it back.
6. Somebody mentioned gets a notice INSIDE the app: on any Maximo page, a small notice
   "Alex mentioned you in DW-033 · 84 Lumber Conroe" that opens the project with the chat open, and a
   count on the Display Walls tab until they read it.
7. The projects list shows, on each row, that there are unread chat messages (and marks a mention).

## Non-goals (delivery 1)

- No e-mail of any kind (Andre: "não precisa mandar nada pra ninguém agora").
- No system push (the Windows / phone notification with Maximo closed): delivery 2.
- No photos, files or audio in the chat: delivery 2 (photos and files), audio not planned.
- No translation, no search, no replies/quotes.
- No editing and no deleting of a message (my call: the orders system's chat has neither; say so if
  Alex asks).
- Comments are not touched: same place, same behaviour, not copied into the chat.

## Anti-goals

- A message from one organisation reaching another, or a non-member of Display Walls reading a chat.
  The typing signal counts too.
- A second place called "comments". The words on screen are "Chat" and "Comments", never mixed.
- Breaking the project page or the projects list (see memory: one stylesheet, one name; new classes
  are grepped first and prefixed `dw-chat`).

## Who

Every active member of Display Walls reads and writes every project's chat, archived and finished
projects included (the same rule as Comments: `private.is_wall_member()` and the org of the session). Admins are members. Nobody else.

## Approaches

- **A. Reuse `wall_comments` and restyle it as a chat.** Cheapest, but Andre wants Comments kept as
  a separate, formal thing. Dropped.
- **B. A new store, live through Supabase Realtime (picked).** New tables for messages and for what
  each person has read; the page listens to inserts and updates of the project's messages
  (`postgres_changes`, which obeys row security) and to a broadcast for typing. This is how the
  orders system's Team Chat works, which Andre named as the model. First use of Realtime in Maximo.
- **C. A new store, polled every few seconds.** No new moving part, but it is not "like WhatsApp"
  (lag, no typing) and it costs a query per open project per tick. Dropped.

## The store (my design; the builder may adjust names, not rules)

- `wall_chat_messages`: `id`, `org_id`, `wall_id` (cascade with the project), `author_id`
  (membership), `body` (not blank, at most 4,000 characters), `mentions uuid[]` (membership ids),
  `reactions jsonb` (`{"👍": [membership ids]}`), `created_at`, `updated_at`.
  Read: wall members of the org. No direct insert/update/delete: everything goes through functions.
- `wall_chat_reads`: (`wall_id`, `membership_id`) → `last_read_at`. Read: one's own rows.
- Functions, all for signed-in wall members, `search_path = ''`, org taken from the session:
  - `wall_chat_send(wall, body, mention_ids[])`: signs and clocks the message; keeps only mention
    ids that are active Display Walls people of the org and are not the author; marks the chat read
    for the author.
  - `wall_chat_react(message, emoji)`: toggles my id under that emoji; only the six emoji allowed
    (👍 ❤️ 😂 😮 🙏 ✅); row locked so two people reacting at once both count.
  - `wall_chat_mark_read(wall)`: sets my `last_read_at` to now.
  - `wall_chat_unread()`: for me, one row per project that has unread messages from other people:
    `wall_id`, `unread`, `mentions` (unread ones that name me). Feeds the list, the tab count and
    the icon. Somebody who has never opened a project's chat has, as their starting point, the
    moment they joined Display Walls: older messages are not "unread" for them. Archived projects
    are left out of the counts (their chat still works when opened).
- Realtime: `wall_chat_messages` joins the `supabase_realtime` publication. The typing signal is a
  broadcast on a channel per project and must be a private channel (authorised by policy on
  `realtime.messages` for wall members of the org). If private broadcast cannot be made to hold in
  this stack, typing is left out of delivery 1 rather than sent on an open channel; say so in the
  report.
- History (`wall_events`) records nothing about the chat: it is talk, not a fact about the project.
- Deleting a project deletes its chat (cascade); the delete confirmation's counts are not changed.

## The screens (copy in English)

**Project page.** A "Chat" button with a speech-bubble icon in the head of the project, beside the
existing chips (NEW / Files / PRIORITY), with the unread count on it in `--font-fig`. Opening it (or
arriving with `?chat=1`) slides the panel in: about 420 px on desktop over the page's right side
with the page still usable behind it; full screen on a phone. Closing: the ✕, Escape, or the button
again.

```
┌──────────────────────────────┐
│ Chat · DW-033            ✕   │
│ 84 Lumber Conroe             │
├──────────────────────────────┤
│          — Today —           │
│ Alex Mattos  10:42           │
│ ┌──────────────────────┐     │
│ │ @Gabriela the render │     │
│ │ is up                │ 👍 2│
│ └──────────────────────┘     │
│                  ┌─────────┐ │
│            10:44 │ on it   │ │
│                  └─────────┘ │
│ Alex is typing…              │
├──────────────────────────────┤
│ Message… @ to call someone ➤ │
└──────────────────────────────┘
```

- Enter sends, Shift+Enter breaks the line. The list sticks to the bottom when I am at the bottom;
  if I have scrolled up, new messages show a "New messages ↓" pill instead of jumping.
- Opening the panel, and receiving a message while it is open and the tab is visible, marks the chat
  read. The first unread message gets a "New" line when the panel opens.
- Reactions: hovering a message (long-press on a phone) offers the six emoji; counts sit under the
  bubble; mine are marked; hovering a count names the people.
- A mention of me is marked the way Comments marks it (`dw-mention`, `data-me`).
- Empty: "No messages yet. Say something to the team."
- The newest 200 messages load; "Earlier messages" loads 200 more.
- A send that fails keeps the text in the box and says why.

**Projects list.** On a row with unread chat: a small speech-bubble with the count next to the
project name; when one of them mentions me, it carries an `@`. Nothing on rows with none. The list's
order and columns do not change.

**Anywhere in Maximo, for Display Walls members only.** The Display Walls tab (it lives in
`tab-bar.tsx`) carries the number of unread mentions; on a phone the same count sits on whatever
leads that person to Display Walls (the "Projects" tab for a walls-only person, the menu link for
the others). Somebody who was away sees the count when they come back, not a notice: the notice is
only for a mention that arrives while Maximo is open. When a message that mentions me arrives while I am not looking at that
chat, a notice appears at the top right for eight seconds, "<Name> mentioned you in <code> ·
<project>", pressed to go to `/walls/<id>?chat=1`. No sound, no browser permission.

## Constraints

- Migration applied to production by hand before the deploy, rehearsed in a transaction first
  (the standing publish pattern). Realtime must be confirmed on in the production project for the
  new table before the merge.
- pgTAP test file 72 for every rule above (who reads, who writes, org wall, mention filter, reaction
  toggle and whitelist, unread counts, cascade); unit tests for grouping, day lines, unread/new-line
  position and reaction display; the clean database is the judge.
- No native `<select>`; words in the text face, figures in `--font-fig`; desktop for the page, the
  panel must work at phone width.
- Verified in a browser with two signed-in people at once (live arrival, typing, reaction, mention
  notice, unread counts), then the neighbours looked at: projects list, project page, Comments.

## Left to the builder

File layout, hook shapes, channel names, the icon drawing, animation, how the nav bar shares one
subscription, exact class names (prefixed and grepped).

## Delivery 2 (not designed here)

System push for mentions (service worker, keys, a per-person "allow notifications"), photos and
files in the chat.
