import React, { useState, useEffect } from 'react';

const AutomationDashboard = () => {
    const [history, setHistory] = useState({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchHistory();
        const interval = setInterval(fetchHistory, 10000); // Poll every 10s
        return () => clearInterval(interval);
    }, []);

    const fetchHistory = async () => {
        try {
            const res = await fetch('http://localhost:5000/api/history');
            const data = await res.json();
            setHistory(data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch history", err);
        }
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'completed':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-green-500/20 text-green-400 border border-green-500/30">COMPLETED</span>;
            case 'processing':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 animate-pulse">PROCESSING</span>;
            case 'skipped':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">SKIPPED</span>;
            case 'paused':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30">PAUSED (RETRYING)</span>;
            case 'error':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/30">ERROR</span>;
            default:
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-500/20 text-gray-400">UNKNOWN</span>;
        }
    };

    const sortedVideos = Object.entries(history).sort((a, b) => {
        return new Date(b[1].timestamp) - new Date(a[1].timestamp);
    });

    return (
        <div className="w-full max-w-4xl mx-auto p-6">
            <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
                <span className="text-3xl">🤖</span>
                Post-Live Automation Status
            </h2>

            <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
                {loading ? (
                    <div className="p-8 text-center text-white/50">Loading status...</div>
                ) : sortedVideos.length === 0 ? (
                    <div className="p-12 text-center flex flex-col items-center">
                        <div className="text-4xl mb-4">💤</div>
                        <h3 className="text-xl text-white font-medium">No videos processed yet</h3>
                        <p className="text-white/40 mt-2">The system is watching for new uploads...</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-white/5 border-b border-white/10 text-white/60 text-sm uppercase tracking-wider">
                                    <th className="p-4 rounded-tl-lg">Video ID</th>
                                    <th className="p-4">Time</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 rounded-tr-lg">Details</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {sortedVideos.map(([videoId, data]) => (
                                    <tr key={videoId} className="hover:bg-white/5 transition-colors">
                                        <td className="p-4 text-white font-mono text-sm">
                                            <a
                                                href={`https://youtu.be/${videoId}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="hover:text-amber-400 flex items-center gap-2"
                                            >
                                                {videoId}
                                                <svg className="w-4 h-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                                            </a>
                                        </td>
                                        <td className="p-4 text-white/70 text-sm">
                                            {new Date(data.timestamp).toLocaleString()}
                                        </td>
                                        <td className="p-4">
                                            {getStatusBadge(data.status)}
                                        </td>
                                        <td className="p-4 text-white/60 text-sm">
                                            {data.reason === 'insufficient_english' && (
                                                <span className="flex items-center gap-2 text-yellow-200/70">
                                                    <span className="text-lg">🗣️</span>
                                                    Detected {data.count} English sentences (Min: 10)
                                                </span>
                                            )}
                                            {data.error && (
                                                <span className="text-red-400 truncate max-w-xs block" title={data.error}>
                                                    {data.error}
                                                </span>
                                            )}
                                            {data.status === 'completed' && (
                                                <span className="text-green-400 flex items-center gap-2">
                                                    <span className="text-lg">✨</span>
                                                    Subtitles injected (FR, DE, IT, ES)
                                                </span>
                                            )}
                                            {data.status === 'processing' && (
                                                <div className="w-full max-w-xs">
                                                    <div className="flex justify-between text-xs text-blue-300 mb-1">
                                                        <span>{data.step || 'Initializing...'}</span>
                                                        <span>{data.progress || 0}%</span>
                                                    </div>
                                                    <div className="w-full bg-blue-500/10 rounded-full h-1.5 overflow-hidden">
                                                        <div
                                                            className="bg-blue-400 h-full rounded-full transition-all duration-500 ease-out"
                                                            style={{ width: `${data.progress || 5}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AutomationDashboard;
