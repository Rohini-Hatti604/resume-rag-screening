import React, { useState } from 'react';
import './App.css';

type AnalysisResponse = {
  sessionId: string;
  matchScore: number;
  strengths: string[];
  gaps: string[];
  insights: string[];
  summary: string;
};

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

const API_BASE = 'http://localhost:4000';

function App() {
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const handleUpload = async () => {
    setError(null);
    if (!resumeFile || !jdFile) {
      setError('Please upload both resume and job description.');
      return;
    }

    const formData = new FormData();
    formData.append('resume', resumeFile);
    formData.append('jobDescription', jdFile);

    setLoadingAnalysis(true);
    try {
      const res = await fetch(`${API_BASE}/api/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Upload failed');
      }

      const data: AnalysisResponse = await res.json();
      setAnalysis(data);
      setChatHistory([]);
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleAsk = async () => {
    if (!analysis?.sessionId) {
      setError('Please run analysis first.');
      return;
    }
    if (!question.trim()) return;

    setError(null);
    setChatLoading(true);

    const newHistory: ChatMessage[] = [
      ...chatHistory,
      { role: 'user', content: question },
    ];
    setChatHistory(newHistory);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: analysis.sessionId, question }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Chat request failed');
      }

      const data: { answer: string } = await res.json();
      setChatHistory([
        ...newHistory,
        { role: 'assistant', content: data.answer },
      ]);
      setQuestion('');
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="app-root">
      <header className="app-header">
        <h1>Resume Screening Tool</h1>
        <p>Upload a resume and job description, get a match score, and ask questions via AI chat.</p>
      </header>

      <main className="app-main">
        <section className="card upload-card">
          <h2>1. Upload Resume &amp; Job Description</h2>
          <div className="upload-row">
            <div className="upload-field">
              <label>Resume (PDF or TXT)</label>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={e => setResumeFile(e.target.files?.[0] || null)}
              />
              {resumeFile && <span className="file-name">{resumeFile.name}</span>}
            </div>
            <div className="upload-field">
              <label>Job Description (PDF or TXT)</label>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={e => setJdFile(e.target.files?.[0] || null)}
              />
              {jdFile && <span className="file-name">{jdFile.name}</span>}
            </div>
          </div>
          <button
            className="primary-button"
            onClick={handleUpload}
            disabled={loadingAnalysis}
          >
            {loadingAnalysis ? 'Analyzing…' : 'Analyze Match'}
          </button>
          {error && <div className="error-text">{error}</div>}
        </section>

        {analysis && (
          <section className="card analysis-card">
            <h2>2. Match Analysis</h2>
            <div className="match-score">{analysis.matchScore}% Match</div>
            <p className="summary-text">{analysis.summary}</p>
            <div className="analysis-columns">
              <div>
                <h3>Strengths</h3>
                <ul>
                  {analysis.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Gaps</h3>
                <ul>
                  {analysis.gaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Key Insights</h3>
                <ul>
                  {analysis.insights.map((ins, i) => (
                    <li key={i}>{ins}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {analysis && (
          <section className="card chat-card">
            <h2>3. Ask Questions About This Candidate</h2>
            <div className="chat-window">
              {chatHistory.length === 0 && (
                <div className="chat-placeholder">
                  Try questions like:
                  <ul>
                    <li>Does this candidate have a degree from a state university?</li>
                    <li>Can they lead a backend team?</li>
                    <li>What is their experience with PostgreSQL?</li>
                  </ul>
                </div>
              )}
              {chatHistory.map((msg, idx) => (
                <div
                  key={idx}
                  className={`chat-message ${msg.role === 'user' ? 'user' : 'assistant'}`}
                >
                  <div className="chat-role">{msg.role === 'user' ? 'You' : 'AI'}</div>
                  <div className="chat-bubble">{msg.content}</div>
                </div>
              ))}
            </div>
            <div className="chat-input-row">
              <input
                type="text"
                placeholder="Type your question…"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAsk();
                  }
                }}
              />
              <button
                className="primary-button"
                onClick={handleAsk}
                disabled={chatLoading}
              >
                {chatLoading ? 'Asking…' : 'Ask'}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
