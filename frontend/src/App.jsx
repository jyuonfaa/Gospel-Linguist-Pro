import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Mic, Play, Square, Settings, Activity, Globe, MessageSquare, Layout } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import AutomationDashboard from './components/AutomationDashboard';

const socket = io('http://localhost:5000');

const App = () => {
    const [isLive, setIsLive] = useState(false);
    const [subtitles, setSubtitles] = useState([]);
    const [activeTab, setActiveTab] = useState('preview');
    const [viewMode, setViewMode] = useState('live'); // 'live' or 'automation'

    const getLanguageName = (code) => {
        const names = {
            'fr': 'French',
            'de': 'German',
            'es': 'Spanish',
            'it': 'Italian',
            'en': 'English'
        };
        return names[code.toLowerCase()] || code;
    };

    useEffect(() => {
        socket.on('subtitle-update', (data) => {
            setSubtitles((prev) => [data, ...prev].slice(0, 50));
        });

        return () => {
            socket.off('subtitle-update');
        };
    }, []);

    const toggleService = () => {
        if (isLive) {
            socket.emit('stop-service');
            setIsLive(false);
        } else {
            socket.emit('start-service');
            setIsLive(true);
        }
    };

    // Check for OBS Overlay Mode
    const urlParams = new URLSearchParams(window.location.search);
    const isOverlayMode = urlParams.get('mode') === 'obs';
    const targetLang = urlParams.get('lang'); // e.g., 'fr', 'es', 'de', 'it'

    // OBS Overlay View
    if (isOverlayMode) {
        // Force body transparent for OBS
        document.body.style.backgroundColor = 'transparent';

        return (
            <div className="min-h-screen w-full bg-transparent flex flex-col justify-end items-center pb-16 px-12 overflow-hidden font-sans">
                <style dangerouslySetInnerHTML={{
                    __html: `
                    .yt-caption {
                        background-color: rgba(0, 0, 0, 0.75);
                        color: white;
                        font-family: "Roboto", "Arial", sans-serif;
                        padding: 4px 12px;
                        border-radius: 4px;
                        display: inline-block;
                        box-decoration-break: clone;
                        -webkit-box-decoration-break: clone;
                    }
                `}} />

                <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-2">
                    <AnimatePresence initial={false}>
                        {subtitles.slice(0, 2).reverse().map((sub, i) => ( // Show only last 2, newest at bottom
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                className="text-center"
                            >
                                {/* If no specific language is requested, show Original English */}
                                {!targetLang && (
                                    <span className="yt-caption text-2xl mb-1 leading-normal">
                                        {sub.original}
                                    </span>
                                )}

                                <div className="flex flex-col items-center gap-1 mt-1">
                                    {Object.entries(sub.translations)
                                        // Filter matching lang
                                        .filter(([code]) => !targetLang || code === targetLang)
                                        .map(([lang, text]) => (
                                            <span key={lang} className="yt-caption text-3xl font-medium leading-relaxed">
                                                {text}
                                            </span>
                                        ))}
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0f172a] text-slate-100 font-sans selection:bg-indigo-500/30">
            {/* ... rest of the standard UI ... */}
            {/* Header */}
            <nav className="border-b border-white/10 bg-black/20 backdrop-blur-md sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-fuchsia-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                            <Globe className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <h1 className="font-bold text-lg tracking-tight">Believers Worship Centre</h1>
                            <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">Live translation dashboard</p>
                        </div>
                    </div>

                    <div className="flex items-center bg-white/5 rounded-lg p-1 border border-white/10">
                        <button
                            onClick={() => setViewMode('live')}
                            className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${viewMode === 'live' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
                        >
                            LIVE STUDIO
                        </button>
                        <button
                            onClick={() => setViewMode('automation')}
                            className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${viewMode === 'automation' ? 'bg-fuchsia-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
                        >
                            AUTOMATION
                        </button>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${isLive ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-slate-500/10 border-slate-500/20 text-slate-400'}`}>
                            <span className={`w-2 h-2 rounded-full ${isLive ? 'bg-red-500 animate-pulse' : 'bg-slate-400'}`}></span>
                            {isLive ? 'LIVE CAPTIONING ACTIVE' : 'SERVICE OFFLINE'}
                        </div>
                        <button className="p-2 hover:bg-white/5 rounded-lg transition-colors">
                            <Settings className="w-5 h-5 text-slate-400" />
                        </button>
                    </div>
                </div>
            </nav>

            {viewMode === 'automation' ? (
                <AutomationDashboard />
            ) : (
                <main className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-12 gap-8">
                    {/* Sidebar / Controls */}
                    <div className="col-span-12 lg:col-span-3 space-y-6">
                        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 shadow-xl">
                            <h2 className="text-sm font-semibold mb-4 text-slate-400 uppercase tracking-wider">Service Controls</h2>
                            <button
                                onClick={toggleService}
                                className={`w-full py-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all active:scale-95 shadow-lg ${isLive
                                    ? 'bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 shadow-red-500/20'
                                    : 'bg-gradient-to-r from-blue-600 to-fuchsia-600 hover:from-blue-700 hover:to-fuchsia-700 shadow-blue-500/20'
                                    }`}
                            >
                                {isLive ? (
                                    <><Square className="w-5 h-5 fill-current" /> Stop Translation</>
                                ) : (
                                    <><Play className="w-5 h-5 fill-current" /> Start Service</>
                                )}
                            </button>

                            <div className="mt-6 space-y-4">
                                <div className="p-4 bg-black/30 rounded-lg border border-white/5">
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="text-xs text-slate-400">Target Languages</span>
                                        <span className="text-xs font-semibold text-blue-400">4 Active</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        {['fr', 'de', 'it', 'es'].map(lang => (
                                            <span key={lang} className="px-2 py-1 bg-white/5 border border-white/10 rounded-md text-[10px] font-bold">{getLanguageName(lang)}</span>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6">
                            <h2 className="text-sm font-semibold mb-4 text-slate-400 uppercase tracking-wider">System Health</h2>
                            <div className="space-y-4">
                                <div className="flex items-center gap-3">
                                    <Activity className="w-4 h-4 text-white" />
                                    <div className="flex-1">
                                        <div className="flex justify-between text-[11px] mb-1">
                                            <span>ASR Latency</span>
                                            <span className="text-blue-400 font-mono">0.82s</span>
                                        </div>
                                        <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                            <div className="w-[30%] h-full bg-gradient-to-r from-blue-500 to-fuchsia-500"></div>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Mic className="w-4 h-4 text-fuchsia-500" />
                                    <div className="flex-1">
                                        <div className="flex justify-between text-[11px] mb-1">
                                            <span>Input Level</span>
                                            <span className="text-fuchsia-400 font-mono">-12dB</span>
                                        </div>
                                        <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                                            <div className="w-[65%] h-full bg-fuchsia-500"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Main Content Area */}
                    <div className="col-span-12 lg:col-span-9 space-y-6">
                        <div className="bg-white/[0.03] border border-white/10 rounded-3xl p-6 min-h-[600px] flex flex-col shadow-2xl relative overflow-hidden">
                            {/* Gloss Effect */}
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent opacity-50"></div>

                            <div className="flex items-center justify-between mb-8 border-b border-white/5 pb-6">
                                <div className="flex gap-1 bg-black/40 p-1 rounded-xl border border-white/5">
                                    <button
                                        onClick={() => setActiveTab('preview')}
                                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'preview' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                    >
                                        Live Preview
                                    </button>
                                    <button
                                        onClick={() => setActiveTab('logs')}
                                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'logs' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                    >
                                        Activity Logs
                                    </button>
                                </div>
                                <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
                                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                    POLLING YOUTUBE API
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto pr-2 space-y-4 custom-scrollbar">
                                <AnimatePresence initial={false}>
                                    {subtitles.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-4">
                                            <MessageSquare className="w-12 h-12 opacity-20" />
                                            <p className="text-sm font-medium opacity-40">Awaiting audio input...</p>
                                        </div>
                                    ) : (
                                        subtitles.map((sub, i) => (
                                            <motion.div
                                                key={i}
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                className="bg-white/[0.02] border-l-4 border-blue-500 rounded-r-xl p-4 hover:bg-white/[0.04] transition-colors"
                                            >
                                                <div className="flex items-start gap-4">
                                                    <div className="flex-1">
                                                        <p className="text-base font-semibold text-white mb-2">
                                                            {sub.original}
                                                        </p>
                                                        <div className="flex flex-wrap gap-2">
                                                            {Object.entries(sub.translations).map(([lang, text]) => (
                                                                <div key={lang} className="flex gap-2 py-1 px-3 rounded-full bg-blue-500/10 border border-blue-500/20 items-center">
                                                                    <span className="text-[9px] font-black text-blue-400 uppercase">{getLanguageName(lang)}</span>
                                                                    <p className="text-[11px] text-slate-300">{text}</p>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        ))
                                    )}
                                </AnimatePresence>
                            </div>
                        </div>
                    </div>

                    <style dangerouslySetInnerHTML={{
                        __html: `
            .custom-scrollbar::-webkit-scrollbar {
              width: 6px;
            }
            .custom-scrollbar::-webkit-scrollbar-track {
              background: transparent;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb {
              background: rgba(255, 255, 255, 0.05);
              border-radius: 10px;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
              background: rgba(255, 255, 255, 0.1);
            }
          `}} />
                </main>
            )}
        </div>
    );
};

export default App;
