# 🚀 Complete Deployment Guide

## Step 1: Create Procfile for Railway

**Copy-paste this command in your terminal:**

```bash
cd backend
echo "web: python -m uvicorn main:app --host 0.0.0.0 --port \$PORT" > Procfile
```

## Step 2: Add to Your Team's GitHub Repository

**If your team repo is at a different location, navigate there first:**

```bash
# Navigate to your team's repository (replace with actual path)
cd /path/to/your-teams-repo

# Copy your backend folder to the team repo
cp -r C:/Users/furqa/Documents/backend ./backend

# Add to git
git add backend/
git commit -m "Add FastAPI backend with Firebase auth and file management"
git push origin main
```

**Alternative - If you need to move the backend folder:**

```bash
# If you want to move instead of copy
mv C:/Users/furqa/Documents/backend /path/to/your-teams-repo/backend
```

## Step 3: Deploy to Railway

**Go to [railway.app](https://railway.app) and:**

1. Click "Start a New Project"
2. Click "Deploy from GitHub repo"
3. Select your team's repository
4. Choose the `backend` folder
5. Railway automatically detects Python and deploys

## Step 4: Set Environment Variable

**In Railway Dashboard:**

1. Go to your deployed service
2. Click "Variables" tab
3. Add new variable:
   - **Key:** `FIREBASE_PROJECT_ID`
   - **Value:** `your-actual-firebase-project-id`
4. Click "Deploy"

## Step 5: Get Your Production URL

**Railway will give you a URL like:**
```
https://backend-production-abcd.up.railway.app
```

**Update your frontend to use this URL instead of localhost:8080**

## Step 6: Test Your Deployed Backend

**Test these URLs in your browser:**

- Health Check: `https://your-url/healthz`
- API Docs: `https://your-url/docs`

## 🎉 You're Live!

Your backend is now deployed and ready for your frontend to use!

## Files That Will Be Deployed

```
backend/
├── main.py              ✅ Your FastAPI app
├── requirements.txt     ✅ Dependencies
├── README.md           ✅ Documentation
├── Procfile            ✅ Railway deployment config
└── DEPLOYMENT_GUIDE.md ✅ This guide
```

## Troubleshooting

**If deployment fails:**
1. Check Railway logs for errors
2. Verify `FIREBASE_PROJECT_ID` is set correctly
3. Make sure Procfile was created properly

**If you get CORS errors:**
1. The backend already has CORS enabled for all origins
2. Make sure you're using the Railway URL, not localhost

## Production Checklist

- [ ] Procfile created
- [ ] Code pushed to team's GitHub repo
- [ ] Railway connected to GitHub repo
- [ ] Environment variable `FIREBASE_PROJECT_ID` set
- [ ] Deployment successful
- [ ] Health check endpoint working
- [ ] Frontend updated with production URL
- [ ] File upload/download tested in production