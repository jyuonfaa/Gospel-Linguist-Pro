# OAuth Token Setup Guide (Manual Method)

Follow these steps to generate your YouTube API access token:

## Step 1: Get Your Client ID and Secret
1. Open your `client_secret.json` file
2. Copy the `client_id` value
3. Copy the `client_secret` value
4. Keep these handy for the next step

## Step 2: Generate Token via OAuth Playground

1. Go to: https://developers.google.com/oauthplayground/

2. Click the **Settings** icon (⚙️) in the top-right corner

3. Check the box: **"Use your own OAuth credentials"**

4. Paste your:
   - **OAuth Client ID**: (from client_secret.json)
   - **OAuth Client secret**: (from client_secret.json)

5. In the left panel, find **"YouTube Data API v3"**

6. Check this scope:
   ```
   https://www.googleapis.com/auth/youtube.force-ssl
   ```

7. Click **"Authorize APIs"** button

8. **Log in with the Google account that owns the YouTube channel** (UCauZQZk95PxDOC_9Cy7gmMw)

9. Click **"Allow"** when prompted

10. You'll be redirected back to the playground. Click **"Exchange authorization code for tokens"**

11. Copy the **"Refresh token"** value (it starts with `1//`)

## Step 3: Save the Token

1. Open the `.env` file in the backend folder

2. Add this line:
   ```
   YOUTUBE_REFRESH_TOKEN=paste_your_refresh_token_here
   ```

3. Save the file

## Done!

Now you can run `node manager.js` and it will automatically use this token to access your YouTube channel!
