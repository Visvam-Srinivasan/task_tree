# TaskTree

A personal to-do app that shows tasks as a tree.
**Chapters** (projects) → **tasks** → **subtasks** (nested as deep as you like), with a split **list + graph** view.

- Each item can be a task with a title, description, deadline and Eisenhower priority, or a habit that repeats daily, weekly, or monthly
- Completing a habit resets it to incomplete when its next repeat interval begins
- An animated checkbox makes a completed task translucent and struck through, with a small confetti burst
- Archive keeps a task (and its subtasks) but greys and hatches it; a toolbar toggle shows or hides archived tasks
- Delete removes a task and all of its subtasks, after a confirmation that shows the count
- **Notes** page with a grid of editable notes, bullet points, and checklists
- Collapse and expand subtrees, and export/import JSON backups
- Header controls: a **List view** toggle, a sun/moon **light/dark theme** button (themes the whole UI; your choice is remembered, and the first visit follows your OS setting), and a **•••** menu with *Show archived*, *Layout (top-down / left-right)*, backups, shortcuts and sign out
- Keyboard (with a task selected): `Tab` add subtask · `Enter` add sibling · `Space` done · `A` archive · `Del` delete · `N` new task · `Esc` close

Stack: Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · React Flow (`@xyflow/react`) · Zustand · Motion · Supabase.

---

## 1. Run it locally (no backend needed)

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase keys the app runs in **Local only** mode (a badge appears in the header), and data is saved in this browser's `localStorage`. This is useful for trying it out, but the data won't follow you to other devices.

## 2. Set up Supabase (database and login)

1. Create a free project at https://supabase.com.
2. **Create the tables:** open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   This creates the `chapters`, `tasks`, and `notes` tables, turns on Row Level Security (you only ever see your own rows), and adds `ON DELETE CASCADE` so deleting a task deletes its subtasks. If your project already has TaskTree's tables, run the updated schema again to add the notes table and habit fields.
3. **Create your account:** go to **Authentication → Users → Add user → Create new user**, enter your email and a password, and tick *Auto Confirm User*.
4. **Block other sign-ups:** in the **Authentication** sign-in/provider settings, turn off **"Allow new users to sign up"**. The app has no sign-up form, and this makes sure nobody else can register through the API either.
5. **Copy your keys:** in **Project Settings → API Keys** (or **API**), copy the **Project URL** and the **publishable** key. The legacy `anon` key also works.
6. Create `.env.local` in the project root:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

7. Restart `npm run dev`. You'll see the sign-in screen; log in with the account from step 3. On first load the app adds a small "Getting started" chapter, which you can delete.

> The publishable/anon key is meant to be public: it ships to the browser. Row Level Security is what protects your data. Never put the `service_role`/secret key in a `NEXT_PUBLIC_` variable.

**Moving your local data across:** before adding the keys, use **••• → Export JSON backup** in local mode. After signing in, use **Import JSON backup**.

## 3. Deploy to Vercel

1. Push the project to a GitHub repository (`.gitignore` already excludes `node_modules`, `.next` and `.env*.local`):

   ```bash
   git init && git add . && git commit -m "TaskTree"
   git branch -M main
   git remote add origin https://github.com/<you>/tasktree.git
   git push -u origin main
   ```

2. At https://vercel.com/new, import the repo. The framework is detected as Next.js, so no build settings need changing.
3. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with the same values as `.env.local`.
   Optionally, add `CRON_SECRET` set to any long random string.
4. Click **Deploy**. Your app is now live at `https://<project>.vercel.app` and works from any device.

Every later `git push` to `main` redeploys automatically.

### Keeping the free Supabase project awake

Supabase pauses free projects after about a week with no database activity. Your data is kept, but you have to click *Resume* in the dashboard. `vercel.json` schedules a daily cron job that calls `/api/keepalive`, which runs one tiny query to prevent this. If you set `CRON_SECRET`, Vercel sends it automatically and the route rejects any other caller.

---

## Project structure

```
app/
  page.tsx               client-only entry (loads the workspace)
  layout.tsx, globals.css
  api/keepalive/route.ts daily ping for Supabase
components/
  Workspace.tsx          auth gate, toolbar, split view, keyboard shortcuts
  TaskGraph.tsx          React Flow canvas, fit/pan behaviour
  TaskNode.tsx           task and chapter node cards
  TaskList.tsx           collapsible outline view
  NotesPage.tsx          notes grid and rich note editor
  TaskDrawer.tsx         editor panel (title, description, Eisenhower grid, deadline)
  AnimatedCheckbox.tsx   the completion animation + confetti
  ChapterSidebar.tsx     chapters: add, rename, recolour, delete
  Overlays.tsx           confirm dialogs and toasts
  Login.tsx
lib/
  types.ts               Chapter / Task types
  store.ts               Zustand store: optimistic updates, debounced saves
  storage.ts             storage adapters: localStorage or Supabase
  layout.ts              order-preserving tree layout → React Flow nodes/edges
  tree.ts                tree helpers, quadrants, deadline states
  supabase.ts            Supabase client
supabase/schema.sql      tables, indexes, RLS policies
```

## How saving works

- Every action updates the UI immediately, then saves in the background. If a save fails, you see a toast and the app reloads your data from the database.
- Typing in the title or description is saved 400 ms after you stop typing. Pending edits are also flushed when you close the tab.
- Tasks are stored as an adjacency list (`parent_id`). Recursive delete is done by Postgres (`ON DELETE CASCADE`) and, in local mode, by walking the tree.
- Behaviour rules:
  - **Completing a task that has open subtasks** asks whether to complete them too.
  - **Archiving** applies to the whole subtree. **Unarchiving** restores the whole subtree.
  - **Deleting** a task also deletes its subtasks.
- UI preferences (list panel, archived toggle, layout direction, collapsed nodes, last chapter) are kept per browser in `localStorage`.

## Customising

- **Dark mode colours:** components use Tailwind `dark:` classes. Edge and archived colours are CSS variables in `app/globals.css`

- **Quadrant names and colours:** `QUADRANTS` in `lib/tree.ts`
- **Chapter colour palette:** `CHAPTER_COLORS` in `lib/tree.ts`
- **Node size and spacing:** `TASK_W`, `TASK_H` and the gap constants in `lib/layout.ts` (keep the card's fixed height in `TaskNode.tsx` in sync)
- **Turn off confetti:** remove the `confetti(...)` call in `AnimatedCheckbox.tsx`
