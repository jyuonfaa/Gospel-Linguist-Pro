const { google } = require('googleapis');
const { OAuth2Client } = require('google-auth-library');
const fs = require('fs-extra');
const path = require('path');
const youtubedl = require('youtube-dl-exec');
const cron = require('node-cron');
const WebSocket = require('ws');
const { translate } = require('google-translate-api-x');
const https = require('https');
require('dotenv').config();

// Static binaries to avoid system PATH issues
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;

// Constants
const CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID;
const DEEPGRAM_KEY = process.env.DEEPGRAM_API_KEY;
const HISTORY_FILE = path.join(__dirname, 'processed_videos.json');
const CREDENTIALS_PATH = path.join(__dirname, 'client_secret.json');
const TEMP_DIR = path.join(__dirname, 'temp');

// YouTube API Setup
let youtube = null;
const SCOPES = ['https://www.googleapis.com/auth/youtube.force-ssl'];

async function getAuthenticatedClient() {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        throw new Error('client_secret.json not found in backend folder');
    }

    const content = await fs.readFile(CREDENTIALS_PATH);
    const credentials = JSON.parse(content);
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new OAuth2Client(client_id, client_secret, redirect_uris[0]);

    // Use manual refresh token from .env
    const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
    if (!refreshToken) {
        throw new Error('YOUTUBE_REFRESH_TOKEN not found in .env file. Please follow OAUTH_SETUP.md');
    }

    oAuth2Client.setCredentials({
        refresh_token: refreshToken
    });

    return google.youtube({ version: 'v3', auth: oAuth2Client });
}

// History Tracking
async function loadHistory() {
    if (!fs.existsSync(HISTORY_FILE)) return {};
    return await fs.readJson(HISTORY_FILE);
}

async function updateHistory(videoId, status, details = {}) {
    const history = await loadHistory();
    history[videoId] = {
        status,
        timestamp: new Date().toISOString(),
        ...details
    };
    await fs.writeJson(HISTORY_FILE, history, { spaces: 2 });
}

// Global Lock
let isPolling = false;

// Core Logic: The "Watchdog" Loop
async function pollForVideos() {
    if (isPolling) {
        console.log(`[${new Date().toLocaleTimeString()}] ⚠️ Skipping check: Previous job still running.`);
        return;
    }
    isPolling = true;

    console.log(`[${new Date().toLocaleTimeString()}] Checking channel for new uploads...`);
    try {
        if (!youtube) youtube = await getAuthenticatedClient();

        // 1. Get the "Uploads" playlist ID for the channel
        const channelRes = await youtube.channels.list({
            id: CHANNEL_ID,
            part: 'contentDetails'
        });
        const uploadsPlaylistId = channelRes.data.items[0].contentDetails.relatedPlaylists.uploads;

        // 2. List the latest 10 videos in that playlist
        const playlistRes = await youtube.playlistItems.list({
            playlistId: uploadsPlaylistId,
            part: 'snippet',
            maxResults: 10
        });

        const history = await loadHistory();
        const videos = playlistRes.data.items;

        for (const video of videos) {
            const videoId = video.snippet.resourceId.videoId;
            const title = video.snippet.title;

            // Skip if successfully completed or intentionally skipped (low English) or failed permanently
            const entry = history[videoId];
            if (entry && entry.status !== 'error' && entry.status !== 'paused') {
                continue;
            }

            // Retry Logic: "Three Strikes and You're Out"
            if (entry && (entry.status === 'error' || entry.status === 'paused')) {
                const retries = entry.retries || 0;
                if (retries >= 3) {
                    console.log(`\n>>> Skipping permanently failed video: "${title}" (Failed 3 times)`);
                    await updateHistory(videoId, 'failed_permanently', { lastError: entry.error });
                    continue;
                }
                console.log(`\n>>> Retrying video (Attempt ${retries + 1}/3): "${title}"`);
            } else {
                console.log(`\n>>> Found NEW Video: "${title}" (${videoId})`);
            }

            await processVideo(videoId, title);
        }
    } catch (err) {
        console.error('Polling error:', err.message);
    } finally {
        isPolling = false;
    }
}

async function processVideo(videoId, title) {
    try {
        await updateHistory(videoId, 'processing', { progress: 5, step: 'Starting...' });
        console.log(`Step 1: [5%] Downloading audio for video ${videoId}...`);

        // Ensure temp directory exists
        await fs.ensureDir(TEMP_DIR);
        const audioPath = path.join(TEMP_DIR, `${videoId}.mp3`);

        // Download audio using yt-dlp
        await youtubedl(`https://www.youtube.com/watch?v=${videoId}`, {
            extractAudio: true,
            audioFormat: 'mp3',
            output: audioPath,
            noCheckCertificates: true,
            noWarnings: true,
            preferFreeFormats: true,
            ffmpegLocation: path.dirname(ffmpegPath) // Point to our local ffmpeg
        });

        // Verify audio file exists and is not empty
        if (!fs.existsSync(audioPath) || fs.statSync(audioPath).size < 1000) {
            throw new Error('Audio download failed or file is empty');
        }

        console.log(`Step 2: [20%] Transcribing with Deepgram...`);
        await updateHistory(videoId, 'processing', { progress: 20, step: 'Transcribing Audio...' });
        const { transcript, utterances } = await transcribeAudio(audioPath);

        // Check for 10 English statements
        const englishStatements = countEnglishStatements(transcript);
        console.log(`Found ${englishStatements} English statements`);

        if (englishStatements < 10) {
            console.log(`Result: Not enough English found. Skipping.`);
            await updateHistory(videoId, 'skipped', { reason: 'insufficient_english', count: englishStatements });
            await fs.remove(audioPath);
            return;
        }

        console.log(`Result: English Service detected! Generating subtitles...`);

        // Generate and upload captions
        const languages = { de: 'German' };
        let completedLangs = 0;
        const langCount = Object.keys(languages).length;

        for (const [langCode, langName] of Object.entries(languages)) {
            const currentProgress = 40 + Math.floor((completedLangs / langCount) * 50); // 40% to 90%
            await updateHistory(videoId, 'processing', {
                progress: currentProgress,
                step: `Translating to ${langName}...`
            });
            console.log(`- [${currentProgress}%] Translating to ${langName}...`);
            const translatedSrt = await translateTranscript(utterances, langCode);
            const srtPath = path.join(TEMP_DIR, `${videoId}_${langCode}.srt`);
            await fs.writeFile(srtPath, translatedSrt);

            console.log(`- [${currentProgress + 2}%] Uploading ${langName} captions to YouTube...`);
            await uploadCaption(videoId, langCode, langName, srtPath);
            await fs.remove(srtPath);
            completedLangs++;
        }

        // Cleanup
        await fs.remove(audioPath);
        await updateHistory(videoId, 'completed');
        console.log(`✓ Successfully processed video: "${title}"`);

    } catch (err) {
        console.error(`Error processing ${videoId}:`, err.message);

        // Load current history to get retry count
        const currentData = await loadHistory(); // Re-load latest
        const currentRetries = (currentData[videoId]?.retries || 0) + 1;

        await updateHistory(videoId, 'paused', {
            error: err.message,
            retries: currentRetries
        });

        // Cleanup on error
        const audioPath = path.join(TEMP_DIR, `${videoId}.mp3`);
        if (await fs.pathExists(audioPath)) {
            await fs.remove(audioPath);
        }
    }
}

// Transcribe audio using Deepgram Pre-recorded API
async function transcribeAudio(audioPath) {
    return new Promise((resolve, reject) => {
        const audioBuffer = fs.readFileSync(audioPath);

        const options = {
            hostname: 'api.deepgram.com',
            path: '/v1/listen?model=nova-2&smart_format=true&language=en&punctuate=true&utterances=true',
            method: 'POST',
            headers: {
                'Authorization': `Token ${DEEPGRAM_KEY}`,
                'Content-Type': 'audio/mpeg'
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    if (result.error) throw new Error(result.error);

                    // Return both the full transcript text and the detailed utterances with timing
                    const transcript = result.results.channels[0].alternatives[0].paragraphs.transcript;
                    const utterances = result.results.utterances || [];

                    resolve({ transcript, utterances });
                } catch (e) {
                    reject(new Error(`Deepgram Error: ${e.message}`));
                }
            });
        });

        req.on('error', reject);
        req.write(audioBuffer);
        req.end();
    });
}

// Count English statements (checks length AND common English words)
function countEnglishStatements(text) {
    if (!text) return 0;

    // Common English stop words to verify language
    const commonWords = ['the', 'and', 'is', 'to', 'in', 'that', 'it', 'with', 'for', 'are', 'was', 'on', 'at'];

    const sentences = text.split(/[.!?]+/).filter(s => {
        const trimmed = s.trim();
        // 1. Must be reasonably long (> 15 chars)
        if (trimmed.length <= 15) return false;

        // 2. Must contain at least one common English word
        const words = trimmed.toLowerCase().split(/\s+/);
        const hasCommonWord = words.some(w => commonWords.includes(w));

        return hasCommonWord;
    });

    console.log(`Analyzing text: Found ${sentences.length} valid English sentences.`);
    return sentences.length;
}

// Translate transcript and convert to SRT format
async function translateTranscript(utterances, targetLang) {
    let srtContent = '';
    let index = 1;
    let errorCount = 0;

    for (const utterance of utterances) {
        const text = utterance.transcript.trim();
        if (text.length === 0) continue;

        try {
            const translated = await translate(text, { to: targetLang });

            // Use real timestamps from Deepgram
            const startTime = formatSrtTime(utterance.start);
            const endTime = formatSrtTime(utterance.end);

            // Clean up text
            const cleanText = translated.text.replace(/(\r\n|\n|\r)/gm, " ");

            srtContent += `${index}\n${startTime} --> ${endTime}\n${cleanText}\n\n`;
            index++;
        } catch (e) {
            console.error(`Translation error for chunk: ${e.message}`);
            errorCount++;
            if (errorCount > 3) {
                throw new Error(`Too many translation failures (${errorCount}) for ${targetLang}. Aborting.`);
            }
        }
    }

    return srtContent;
}

// Format time for SRT (HH:MM:SS,mmm)
function formatSrtTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const millis = Math.floor((seconds % 1) * 1000);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

// Upload caption to YouTube
async function uploadCaption(videoId, langCode, langName, srtPath) {
    try {
        await youtube.captions.insert({
            part: 'snippet',
            requestBody: {
                snippet: {
                    videoId: videoId,
                    language: langCode,
                    name: langName,
                    isDraft: false
                }
            },
            media: {
                body: fs.createReadStream(srtPath)
            }
        });
        console.log(`  ✓ Uploaded ${langName} track`);
    } catch (err) {
        console.error(`  X Failed to upload ${langName} caption:`, err.message);
    }
}

// Start the loop every 10 minutes
// Cleanup logic for interrupted jobs (Zombie Processing)
async function cleanupStuckJobs() {
    try {
        const history = await loadHistory();
        let changed = false;
        for (const [videoId, entry] of Object.entries(history)) {
            if (entry.status === 'processing') {
                console.log(`⚠️ Found interrupted job for video ${videoId}. Resetting to Error state.`);
                // We keep the retry count so we don't retry infinite times if it keeps crashing us
                const retries = entry.retries || 0;
                history[videoId] = {
                    ...entry,
                    status: 'error',
                    error: 'System Restarted during processing',
                    retries: retries + 1,
                    timestamp: new Date().toISOString()
                };
                changed = true;
            }
        }
        if (changed) {
            await fs.writeJson(HISTORY_FILE, history, { spaces: 2 });
            console.log('✓ Cleanup complete. Stuck jobs bumped to error state.');
        }
    } catch (err) {
        console.error('Cleanup warning:', err.message);
    }
}

// Start the loop every 60 minutes (Hourly)
const interval = 60;
cron.schedule('0 * * * *', pollForVideos);

console.log(`🚀 YouTube Caption Automation Started!`);
console.log(`📡 Polling channel ${CHANNEL_ID} every ${interval} minutes`);

// Run startup cleanup, then start polling
cleanupStuckJobs().then(() => {
    pollForVideos();
});
