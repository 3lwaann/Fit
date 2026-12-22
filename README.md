# JobTrak

Track your job applications and check how well your resume fits a job.

- **Dashboard**: a pipeline view of where your applications go (built with React Flow), response, interview and offer rates, your odds ("1 interview per N applications", "for every 50 applications"), a 30-day forecast, a funnel, weekly activity and streaks, jobs to follow up on, which sources work best, and charts by month, location and role type. Filter by 7 days, 30 days, 90 days, 1 year or all time.
- **Tracker**: add, edit and delete jobs. Sort by any column, filter by source, location, response, stage or date, search, and update a job's response or stage in one click. Import a CSV or Excel file (columns like Company, Job Title, Date Applied, Location, Source, Update, Stage). Export to CSV.
- **Add job from anywhere**: the top bar has an Add job button. Paste a job link (LinkedIn, Indeed, Bayt, Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Workday or a company careers page) and it fills in the company, title, location and source. Or switch to **Type it in** and add it by hand.
- **Company logos**: found from the company's site or LinkedIn, then saved in the `company_logos` table so each logo is only looked up once.
- **Analyze & Tailor**: paste a job link or description to get a fit score, an **ATS score** (keywords + format checks), tips, a tailored resume and a cover letter, each shown as a PDF preview next to your tips and downloadable as a clean ATS-friendly PDF. Each requirement is rated 0 to 100 against a strict rubric, then the fit score mixes in the job's keyword match (25%) and is capped when must-haves are missing, so scores are realistic instead of always 100.
- **Profile**: the single source for every job check. Upload a PDF/DOCX resume and the app fills in the sections (contact, summary, Experience, Projects, Leadership, Skills, Education, Languages). You check and fix them, then save. The CV the app reads is built from these sections, so a job is never mistaken for a project. A live CV preview and a `your_name_cv.pdf` download are on the same page.
- **Account settings** (avatar menu): your name and sign-in.
- **Do next** (Home): the few things worth doing today. Follow-ups that are due, interviews to prepare for, applications with no reply after 1 to 3 weeks, and saved jobs. Each comes with a ready message that uses only what the tracker knows.
- **Interview prep** (in every job check): likely questions from the job post with the line on your CV that answers each one, common questions for that kind of job, the numbers they may ask about, questions to ask them, your own notes, and a practice mode with a clock. No AI needed.
- **Phone layout**: bottom tab bar (Home, Tracker, + Add job, Tailor, Profile), compact job rows with a quick-update sheet, and charts folded behind one button on Home.
- **Tracker company details**: click a company name to see how many times you applied, interviews, offers, contacts (emails, phones, links) and every role there.
- **Login**: each user signs in with email and password and sees only their own data.

Everything is free to run: Vercel (hosting), Supabase (login + database) and Google Gemini (AI) all have free plans.

## Setup

### 1. Supabase (login and database)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste everything from [`supabase/schema.sql`](./supabase/schema.sql) and click **Run**.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.
4. Optional: to skip email confirmation on sign-up, turn off **Authentication → Sign In / Providers → Email → Confirm email**.
5. In **Authentication → URL Configuration**, set **Site URL** to your Vercel address.

### 2. Gemini (AI)

Create a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).

### 3. Vercel

In your Vercel project, go to **Settings → Environment Variables** and add:

| Name | Value |
| --- | --- |
| `GEMINI_API_KEY` | your Gemini key |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon public key |

Then redeploy. `GEMINI_MODEL` is optional (default `gemini-3.5-flash-lite`).

### Run on your computer

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:3000
```

## How the scores work

- **Fit score**: the AI lists the job's requirements and checks each one against your resume, quoting the line that proves it. The score itself is computed in code from a fixed rubric (must-haves count 3×). Quotes that aren't really in your resume are thrown out.
- **ATS score**: computed in code, no AI. 70% is how many of the job's tools, skills and most used terms appear in your resume; 30% is format checks (email, phone, Experience / Education / Skills headings, length). After tailoring it shows the new score and the one before.
- **Tailoring**: most of it is built in, so the first version appears right away and still works when the AI is busy. A library of about 800 skills, 33 kinds of jobs and a small language model of our own (`public/meaning-v1.bin`, see `scripts/meaning`) pick the skills, lines and order that answer this job and fit the page. AI then improves the wording of the chosen lines only, and each AI line is compared with its original: a new number, tool or claim means it is thrown away. Every choice can be changed in the Customize tab.
- The rewrite and cover letter only use facts from your resume. A rewrite that invents titles, employers or dates is flagged and not saved.

## Tests

```bash
npm test
```

## Tech

Next.js (App Router) · TypeScript · Tailwind · Supabase · Google Gemini (`@google/genai`).

## License

[MIT](./LICENSE)


## Admin page

The `/admin` page lists every user, when they signed up and when they last signed in.
To make yourself an admin, run this once in Supabase (SQL Editor), using your own login email:

```sql
insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
```

Then sign out and in again. An **Admin** link shows up in your account menu (top right).
