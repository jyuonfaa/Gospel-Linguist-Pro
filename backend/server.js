require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const WebSocket = require('ws');
const recorder = require('node-record-lpcm16');

const app = express();
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*", // Allow any origin for debugging (fixes localhost vs 127.0.0.1 issues)
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 5000;
const DEEPGRAM_API_KEY = process.env.DEEPGRAM_API_KEY;

const { translate } = require('google-translate-api-x');

// Helper to translate to multiple languages
const translateText = async (text, targetLangs) => {
    const translations = {};
    const promises = targetLangs.map(async (lang) => {
        try {
            const res = await translate(text, { to: lang });
            translations[lang] = res.text;
        } catch (e) {
            console.error(`Error translating to ${lang}:`, e.message);
            translations[lang] = text; // Fallback to original
        }
    });
    await Promise.all(promises);
    return translations;
};

// API to get processing history
const fs = require('fs-extra');
const path = require('path');
const HISTORY_FILE = path.join(__dirname, 'processed_videos.json');

app.get('/api/history', async (req, res) => {
    try {
        if (!fs.existsSync(HISTORY_FILE)) {
            return res.json({});
        }
        const history = await fs.readJson(HISTORY_FILE);
        res.json(history);
    } catch (err) {
        res.status(500).json({ error: 'Failed to read history' });
    }
});

const languages = ['fr', 'de', 'it', 'es'];

io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    let dgSocket = null;
    let micStream = null;
    let soxProcess = null;

    socket.on('start-service', () => {
        console.log('Starting live translation service with Deepgram (Direct WS)...');

        // Connect directly to Deepgram via WebSocket
        // Connect directly to Deepgram via WebSocket
        // Reverted to strict English (language=en-US) on nova-2.
        // Added translation request for FR, DE, ES, IT
        // Connect directly to Deepgram via WebSocket
        // Switched to 'general' model as 'nova-2' + 'translate' caused a 400 error.
        // Requesting translations for FR, DE, ES, IT
        // Connect directly to Deepgram via WebSocket
        // REVERTED to the "Golden Config" (nova-2 + smart_format) to restore service.
        // Deepgram Translation caused persistent 400 errors (likely plan/parameter conflict).
        // Back to high-quality English transcription.
        dgSocket = new WebSocket('wss://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&language=en-US&encoding=linear16&sample_rate=16000', {
            headers: {
                Authorization: `Token ${DEEPGRAM_API_KEY}`
            }
        });

        dgSocket.on('open', () => {
            console.log('>>> [DEBUG] Deepgram WebSocket connection opened');

            // Manual SoX spawn for better control on Windows
            const { spawn } = require('child_process');

            // Try to use the waveaudio driver explicitly
            const soxArgs = [
                '-q',
                '-t', 'waveaudio',
                process.env.AUDIO_DEVICE || 'default',
                '-r', '16000',
                '-c', '1',
                '-b', '16',
                '-e', 'signed-integer',
                '-t', 'raw',
                '-'
            ];

            console.log(`Spawning SoX: sox ${soxArgs.join(' ')}`);

            soxProcess = spawn('sox', soxArgs);
            micStream = soxProcess.stdout;

            soxProcess.stderr.on('data', (data) => {
                console.error(`SoX Debug: ${data}`);
            });

            soxProcess.on('exit', (code) => {
                if (code !== 0 && code !== null) {
                    console.error(`SoX exited with code ${code}`);
                    socket.emit('system-error', `Microphone error (Code ${code})`);
                }
            });

            // Counter for debug logging
            let chunkCount = 0;
            micStream.on('data', (chunk) => {
                if (dgSocket.readyState === WebSocket.OPEN) {
                    dgSocket.send(chunk);
                    chunkCount++;
                    if (chunkCount % 50 === 0) { // Log every ~50th chunk
                        console.log(`>>> [DEBUG] Audio flowing... (Chunk #${chunkCount})`);
                    }
                }
            });

            console.log('Microphone recording started (Manual SoX)...');
        });

        dgSocket.on('message', (message) => {
            try {
                const data = JSON.parse(message);

                // Log all types of messages for debugging
                if (data.type === 'Results' && data.channel.alternatives[0].transcript) {
                    const transcript = data.channel.alternatives[0].transcript;
                    const isFinal = data.is_final;
                    const confidence = data.channel.alternatives[0].confidence;

                    // DEBUG: Log final results to verify struct
                    if (isFinal) {
                        console.log('>>> [DEBUG] Final Result:', JSON.stringify(data.channel.alternatives[0], null, 2));
                    }

                    // Confidence filtering logic
                    // Restored to 0.80 to ensure Twi/background noise is filtered out.
                    if (confidence < 0.8) {
                        console.log(`[LOW CONFIDENCE] Ignored: "${transcript}" (Confidence: ${confidence})`);
                        return;
                    }

                    console.log(`[${isFinal ? 'FINAL' : 'INTERIM'}] (Conf: ${confidence}) ${transcript}`);

                    if (isFinal) {
                        const payload = {
                            original: transcript,
                            translations: {}
                        };

                        // Use external translation library (Free)
                        // This takes the English text and sends it to Google Translate API
                        translateText(transcript, languages).then(translations => {
                            const payload = {
                                original: transcript,
                                translations: translations
                            };
                            io.emit('subtitle-update', payload);
                        });
                    }
                } else if (data.type === 'Metadata') {
                    console.log('Deepgram Metadata received:', data.request_id);
                }
            } catch (err) {
                console.error('Error parsing Deepgram message:', err);
            }
        });

        dgSocket.on('error', (err) => {
            console.error('Deepgram WebSocket Error:', err);
            socket.emit('system-error', 'Deepgram connection error');
        });

        dgSocket.on('close', (code, reason) => {
            console.log(`Deepgram WebSocket closed. Code: ${code}, Reason: ${reason}`);
        });
    });

    socket.on('stop-service', () => {
        console.log('Stopping live translation service...');
        if (soxProcess) {
            soxProcess.kill();
            soxProcess = null;
        }
        micStream = null;
        if (dgSocket) {
            // Only close if it's not already closing or closed
            if (dgSocket.readyState === WebSocket.OPEN || dgSocket.readyState === WebSocket.CONNECTING) {
                dgSocket.close();
            }
            dgSocket = null;
        }
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected');
        if (soxProcess) {
            soxProcess.kill();
            soxProcess = null;
        }
        if (dgSocket) {
            if (dgSocket.readyState === WebSocket.OPEN || dgSocket.readyState === WebSocket.CONNECTING) {
                dgSocket.close();
            }
        }
    });
});

server.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});
