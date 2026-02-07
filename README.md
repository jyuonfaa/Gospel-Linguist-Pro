# Gospel-Linguist-Pro 🕊️

**Gospel-Linguist-Pro** is a niche automation system for church services. It provides real-time multi-language translation overlays for OBS streams and an automated post-live pipeline. The system detects English uploads, transcribes audio using Deepgram, and injects accurately timed German captions into YouTube videos via the YouTube Data API.

## ✨ Key Features

-   **Live Studio**: Real-time microphone capture with instant translation for live streams.
-   **OBS Overlay**: A transparent browser source for a professional "broadcast-quality" look.
-   **Automated VOD Captions**: A background bot that watches your channel for new uploads.
-   **Accurate Sync**: Precision timing using Deepgram Utterances (SRT format).
-   **Self-Healing**: Automatic crash recovery for interrupted processing jobs.
-   **Automation Dashboard**: A visual interface to monitor translation progress in real-time.

## 🚀 Installation & Setup

1.  **Clone the Repository:**
    ```bash
    git clone https://github.com/YOUR_USERNAME/Gospel-Linguist-Pro.git
    cd Gospel-Linguist-Pro
    ```

2.  **Install Dependencies:**
    ```bash
    # Install backend dependencies
    cd backend && npm install
    
    # Install frontend dependencies
    cd ../frontend && npm install
    ```

3.  **Environment Variables:**
    Create a `.env` file in the `backend` folder with:
    ```env
    DEEPGRAM_API_KEY=your_key
    YOUTUBE_CHANNEL_ID=your_id
    YOUTUBE_REFRESH_TOKEN=your_token
    ```
    Add your `client_secret.json` to the `backend` folder as well.

## 🏁 How to Run

To run the full system, open **3 separate terminals**:

### 1. The Backend (Live Engine)
```bash
cd backend
npm start
```

### 2. The Frontend (Dashboard)
```bash
cd frontend
npm run dev
```
*Access at http://localhost:5173*

### 3. The Automation Bot (Background Worker)
```bash
cd backend
node manager.js
```

## 🎥 OBS Integration
Add a **Browser Source** in OBS with the URL: `http://localhost:5173/?mode=obs&lang=de`
Set width/height to `1920x1080` and check "Refresh browser when scene becomes active".

---
*Built for the mission of global Gospel accessibility.*
