# GitHub Secrets Setup Guide for Vercel CI/CD

## Your Vercel Credentials

Here are your Vercel project IDs and organization ID:

### Backend Project
- **Project ID**: `prj_NZTeHHmHzHN8AUS17Io7D1bYXHIh`
- **Organization ID**: `team_quZCBe7k9CUfJ7zv1ne6cxZz`

### Frontend Project
- **Project ID**: `prj_QGYhW4v0kMK8C4JXPygyLLYnTH6N`
- **Organization ID**: `team_quZCBe7k9CUfJ7zv1ne6cxZz`

---

## Step 1: Get Your Vercel Token

### Option A: Using Vercel CLI (Recommended)
Run this command to generate a token:

```bash
vercel tokens create
```

This will output a token. Copy it and save it securely.

### Option B: Using Vercel Dashboard
1. Go to https://vercel.com/account/tokens
2. Click "Create Token"
3. Give it a name like `github-actions-pos-system`
4. Set expiration (recommended: 90 days)
5. Click "Create"
6. Copy the token immediately (you won't see it again!)

---

## Step 2: Add Secrets to GitHub

### How to Add Secrets:

1. Go to your GitHub repository: `https://github.com/YOUR_USERNAME/pos-system`
2. Click on **Settings** (top right)
3. Click on **Secrets and variables** → **Actions** (left sidebar)
4. Click **New repository secret** (green button)

### Add These 4 Secrets:

#### Secret 1: VERCEL_TOKEN
- **Name**: `VERCEL_TOKEN`
- **Value**: Paste your token from Step 1
- Click **Add secret**

#### Secret 2: VERCEL_ORG_ID
- **Name**: `VERCEL_ORG_ID`
- **Value**: `team_quZCBe7k9CUfJ7zv1ne6cxZz`
- Click **Add secret**

#### Secret 3: VERCEL_PROJECT_ID (Backend)
- **Name**: `VERCEL_PROJECT_ID`
- **Value**: `prj_NZTeHHmHzHN8AUS17Io7D1bYXHIh`
- Click **Add secret**

#### Secret 4: VERCEL_FRONTEND_PROJECT_ID
- **Name**: `VERCEL_FRONTEND_PROJECT_ID`
- **Value**: `prj_QGYhW4v0kMK8C4JXPygyLLYnTH6N`
- Click **Add secret**

---

## Step 3: Verify Secrets Are Added

After adding all secrets, go to **Settings → Secrets and variables → Actions** and you should see:

✅ VERCEL_TOKEN
✅ VERCEL_ORG_ID
✅ VERCEL_PROJECT_ID
✅ VERCEL_FRONTEND_PROJECT_ID

---

## Step 4: Test the CI/CD Pipeline

Push a commit to test:

```bash
git add .
git commit -m "Test CI/CD pipeline setup"
git push
```

Then:
1. Go to your GitHub repo
2. Click on **Actions** (top menu)
3. Watch your workflows run
4. After ~5 minutes, your apps will be deployed to Vercel!

---

## Troubleshooting

### If workflows fail:

1. Check **Actions** → click the failed workflow
2. Look for error messages
3. Most common issues:
   - **Missing secrets**: Make sure all 4 secrets are added
   - **Build errors**: Check `npm install` dependencies
   - **Environment variables**: Backend needs `.env` variables set in Vercel dashboard

### To set backend environment variables in Vercel:

```bash
vercel env pull
```

This pulls environment variables from your `.env` file to Vercel.

---

## What Happens on Each Push

1. **Push to `main` branch** → GitHub Actions workflow starts
2. **Backend workflow**:
   - ✅ Installs dependencies
   - ✅ Checks syntax
   - ✅ Deploys to Vercel
3. **Frontend workflow**:
   - ✅ Installs dependencies
   - ✅ Builds React app
   - ✅ Deploys to Vercel

Your apps will be live within minutes!
