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
