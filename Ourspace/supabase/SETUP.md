# Ourspace Supabase setup

## 1. Create the project

1. Create a Supabase account and a new project.
2. Choose a region reasonably close to the people using the app.
3. Save the database password somewhere private. It is not needed in browser code.
4. Wait for the project to finish provisioning.

## 2. Apply the database schema

1. Open the project dashboard.
2. Go to **SQL Editor** and create a new query.
3. Copy the complete contents of `schema.sql` into the editor.
4. Run the query and check that it completes without errors.

This creates profiles, couples, two-person membership, diary entries, daily answers and memory metadata. Row Level Security is enabled. A user can only read shared content belonging to their couple. Joining by invite code is handled by the `join_couple_by_code` database function.

## 3. Send the browser connection details

In **Project Settings -> API** (or the project's API keys page), copy:
- Project URL
- The publishable key (or legacy `anon` key)

These are intended for browser applications when Row Level Security is correctly configured. Send those two values to the developer working on the frontend.

**Never send or put the `service_role` / secret key in frontend code, GitHub, screenshots, or chat.** It bypasses Row Level Security.

## 4. Important launch checks

- Confirm email authentication settings and the allowed redirect URLs for the deployed site.
- Keep Row Level Security enabled on every exposed table.
- Test with two separate accounts: each should see the same couple's content, while an unrelated third account should see none of it.
- Free projects can pause after a week of low activity and do not include automatic database backups. Export important data periodically.
- Memory image storage bucket and its access policies will be configured in the next implementation step.


## 5. Apply the app-features migration

After the initial `schema.sql` has been applied, run `app_features_migration.sql` in the Supabase SQL Editor. This migration:

- Adds a narrowly scoped RPC for creating a couple as the signed-in user.
- Creates a private `ourspace-memories` Storage bucket with a 5 MB image limit.
- Adds Storage policies that restrict image reads to couple members and uploads/deletes to the uploading member.
- Adds daily-answer and memory tables to the Realtime publication.

The migration is designed to be safe to re-run. Do not put a Supabase secret/service-role key in the browser.

## 6. Configure local authentication redirects

The app uses a relative redirect to its own `auth.html` page. For local development, add the exact URL matching the address in your browser to **Authentication -> URL Configuration -> Redirect URLs**, for example:

- `http://127.0.0.1:5500/Ourspace/auth.html`
- `http://localhost:5500/Ourspace/auth.html`

Keep the deployed production URL in the allow-list when one exists. The Site URL should be the actual deployed app URL, not a directory listing.

## 7. Verify before launch

Use two separate confirmed accounts. Confirm that:
- An account can create only one couple.
- A second account can join using the invite code.
- A third account cannot read either member's profiles, answers, memories, or image objects.
- An account cannot upload an image into another couple's folder or delete another member's image.
- Daily answers persist after reload and appear to the partner.
- Memories persist after reload and are visible to both members.
- Signing out and opening the dashboard URL redirects to the sign-in page.
- Invalid, expired, and already-used invite codes show a useful error.


## 8. Apply the profile and content-controls migration

After the app-features migration, run `profile_and_content_controls_migration.sql` in the Supabase SQL Editor. It:

- Adds the private profile-photo path to profiles and creates the private `ourspace-avatars` bucket.
- Allows both members of a couple to view each other's profile photos, while each account can upload or delete only its own photo.
- Allows authors to edit their own memory captions and dates.
- Allows users to delete their own daily answers.

Do not skip this migration before testing the new profile-photo, memory-edit, or daily-answer-delete controls.
