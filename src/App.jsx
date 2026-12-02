import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLab } from './audio.js';

const STORAGE_KEY = 'resonance-x-records-v1';
const CONDITIONS = [
  { id: 'nature', name: 'Nature-inspired ambience', short: 'Nature', kind: 'nature', detail: 'Synthetic filtered noise and a soft tonal layer; not a nature recording.' },
  { id: 'tone', name: 'Pure tone', short: 'Pure tone', kind: 'tone', detail: 'A steady sine wave at the selected carrier frequency.' },
  { id: 'binaural', name: 'Binaural beat', short: 'Binaural', kind: 'binaural', detail: 'Separate tones are sent to left and right channels. Stereo headphones are required.' },
  { id: 'pink', name: 'Pink noise', short: 'Pink noise', kind: 'pink', detail: 'Synthesized noise with reduced high-frequency energy.' },
  { id: 'white', name: 'White noise', short: 'White noise', kind: 'white', detail: 'Synthesized broadband noise.' },
  { id: 'modulated', name: 'Modulated ambient tone', short: 'Modulated', kind: 'modulated', detail: 'A tone with gentle amplitude modulation.' },
];
const DEFAULT_RATINGS = { relaxation: 5, alertness: 5, focus: 5, comfort: 5, absorption: 5 };
const readRecords = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; } };
const fmtDate = (value) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

function App() {
  const [page, setPage] = useState('overview');
  const [records, setRecords] = useState(readRecords);
  const [volume, setVolume] = useState(8);
  const [frequency, setFrequency] = useState(440);
  const [waveform, setWaveform] = useState('sine');
  const [beat, setBeat] = useState(8);
  const [modulation, setModulation] = useState(4);
  const [active, setActive] = useState(null);
  const [audioError, setAudioError] = useState('');
  const [consented, setConsented] = useState(false);
  const [duration, setDuration] = useState(30);
  const [order, setOrder] = useState([]);
  const [step, setStep] = useState(0);
  const [sessionId, setSessionId] = useState('');
  const [sessionStart, setSessionStart] = useState(null);
  const [ratings, setRatings] = useState(DEFAULT_RATINGS);
  const [note, setNote] = useState('');
  const [participantCode, setParticipantCode] = useState('');
  const [timer, setTimer] = useState(0);
  const [playingExperiment, setPlayingExperiment] = useState(false);
  const audioRef = useRef(null);
  const timerRef = useRef(null);
  const timeoutRef = useRef(null);

  if (!audioRef.current) audioRef.current = new AudioLab();
  const audio = audioRef.current;

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); } catch { /* storage blocked (e.g. private mode) */ } }, [records]);
  useEffect(() => () => { window.clearInterval(timerRef.current); window.clearTimeout(timeoutRef.current); audio.close(); }, []);

  const currentCondition = order[step] || null;
  const avg = (key) => records.length ? (records.reduce((sum, r) => sum + Number(r[key] ?? 0), 0) / records.length).toFixed(1) : '—';
  const conditionCounts = useMemo(() => CONDITIONS.map(c => ({ ...c, count: records.filter(r => r.conditionId === c.id).length })), [records]);

  const configFor = (kind) => ({ kind, frequency: Number(frequency), waveform, beat: Number(beat), modulation: Number(modulation) });
  const play = async (kind) => {
    setAudioError('');
    try { audio.setVolume(volume / 100); await audio.play(configFor(kind)); setActive(kind); }
    catch (e) { setAudioError(e.message || 'Audio could not start.'); }
  };
  const stopAudio = () => { audio.stop(); setActive(null); };
  const changeVolume = (v) => { setVolume(v); audio.setVolume(v / 100); };

  const beginExperiment = () => {
    if (!consented) return;
    const randomized = [...CONDITIONS];
    for (let i = randomized.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [randomized[i], randomized[j]] = [randomized[j], randomized[i]]; }
    setOrder(randomized);
    setStep(0);
    setSessionId(`RX-${Date.now().toString(36).toUpperCase()}`);
    setSessionStart(new Date().toISOString());
    setRatings(DEFAULT_RATINGS);
    setNote('');
    setPlayingExperiment(false);
    setTimer(0);
    setPage('experiment');
  };

  const startCondition = async () => {
    if (!currentCondition) return;
    setAudioError('');
    try {
      await audio.play(configFor(currentCondition.kind));
      setActive(currentCondition.kind);
      setPlayingExperiment(true);
      setTimer(duration);
      window.clearInterval(timerRef.current);
      window.clearTimeout(timeoutRef.current);
      timerRef.current = window.setInterval(() => setTimer(t => Math.max(0, t - 1)), 1000);
      timeoutRef.current = window.setTimeout(() => {
        audio.stop(); setActive(null); setPlayingExperiment(false); window.clearInterval(timerRef.current); setTimer(0);
      }, duration * 1000);
    } catch (e) { setAudioError(e.message || 'Audio could not start.'); }
  };

  const stopCondition = () => {
    window.clearInterval(timerRef.current); window.clearTimeout(timeoutRef.current);
    stopAudio(); setPlayingExperiment(false); setTimer(0);
  };

  const saveResponse = () => {
    if (playingExperiment) stopCondition();
    const record = {
      id: `${sessionId}-${step + 1}`, sessionId, participantCode: participantCode.trim() || 'anonymous',
      sessionStart, completedAt: new Date().toISOString(), conditionId: currentCondition.id,
      conditionName: currentCondition.name, kind: currentCondition.kind,
      audioParameters: { frequency: Number(frequency), waveform, binauralBeatDifference: Number(beat), modulationRate: Number(modulation), volumePercent: volume, durationSeconds: duration },
      ...ratings, note: note.trim()
    };
    setRecords(prev => [record, ...prev]);
    setRatings(DEFAULT_RATINGS); setNote('');
    if (step < order.length - 1) setStep(s => s + 1);
    else { setOrder([]); setPage('complete'); }
  };

  const exportCsv = () => {
    const fields = ['id','sessionId','participantCode','sessionStart','completedAt','conditionName','kind','frequency','waveform','binauralBeatDifference','modulationRate','volumePercent','durationSeconds','relaxation','alertness','focus','comfort','absorption','note'];
    const rows = records.map(r => ({ ...r, frequency: r.audioParameters?.frequency, waveform: r.audioParameters?.waveform, binauralBeatDifference: r.audioParameters?.binauralBeatDifference, modulationRate: r.audioParameters?.modulationRate, volumePercent: r.audioParameters?.volumePercent, durationSeconds: r.audioParameters?.durationSeconds }));
    const quote = (v) => `"${String(v ?? '').replaceAll('"','""')}"`;
    const csv = [fields.join(','), ...rows.map(r => fields.map(f => quote(r[f])).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'resonance-x-research-records.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const clearData = () => {
    if (window.confirm('Delete all RESONANCE X records stored in this browser? This cannot be undone.')) setRecords([]);
  };

  const navItems = [{ id: 'overview', label: 'Overview', icon: '◫' }, { id: 'laboratory', label: 'Acoustic lab', icon: '∿' }, { id: 'experimentSetup', label: 'Experiment', icon: '◎' }, { id: 'analytics', label: 'Research data', icon: '▥' }];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">R<span>×</span></div><div><div className="brand-name">RESONANCE <b>X</b></div><div className="brand-sub">AUDITORY RESEARCH LAB</div></div></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{navItems.map(item => <button key={item.id} className={`nav-item ${page === item.id || (item.id === 'experimentSetup' && ['experiment','complete'].includes(page)) ? 'selected' : ''}`} onClick={() => { if (item.id === 'experimentSetup') setPage('experimentSetup'); else setPage(item.id); }}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="status-dot"/> Local research mode <span className="local-tag">LOCAL</span><p>v0.1.0 · Prototype</p></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div><div className="eyebrow">RESEARCH ENVIRONMENT / AUDITORY PERCEPTION</div><h1>{page === 'overview' ? 'Research overview' : page === 'laboratory' ? 'Acoustic laboratory' : page === 'experimentSetup' || page === 'experiment' ? 'Experimental session' : page === 'analytics' ? 'Research data' : 'Session completed'}</h1></div><div className="topbar-right"><span className="privacy-pill"><span/> Data stored on this device</span><div className="avatar">RX</div></div></header>
      {audioError && <div className="alert error">{audioError}</div>}

      {page === 'overview' && <>
        <section className="hero-panel"><div className="hero-copy"><div className="hero-kicker"><span className="pulse-dot"/> EXPERIMENTAL PLATFORM</div><h2>Understand how<br/><em>you experience sound.</em></h2><p>A controlled auditory exploration environment for generating acoustic stimuli, recording subjective responses, and comparing individual experiences.</p><div className="hero-actions"><button className="btn-primary" onClick={() => setPage('experimentSetup')}>Start an experiment <span>↗</span></button><button className="btn-ghost" onClick={() => setPage('laboratory')}>Open acoustic lab</button></div></div><div className="hero-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="core-glow"/><div className="wave-bars">{Array.from({length: 31}, (_,i)=><i key={i} style={{height:`${18 + Math.abs(Math.sin(i*.58)*64 + Math.cos(i*.22)*18)}px`}}/>)}</div><div className="visual-label label-top">ACOUSTIC SIGNAL <b>● LIVE SYSTEM</b></div><div className="visual-label label-bottom">SIGNAL / PERCEPTION / RESPONSE</div></div></section>
        <div className="section-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h3>Research at a glance</h3></div><span className="muted small">Local browser records</span></div>
        <div className="metric-grid"><Metric label="Recorded responses" value={records.length} icon="▤" hint="Across all sessions"/><Metric label="Experiment sessions" value={new Set(records.map(r=>r.sessionId)).size} icon="◎" hint="Unique session IDs"/><Metric label="Mean relaxation" value={avg('relaxation')} icon="≈" hint="Self-reported · /10"/><Metric label="Mean comfort" value={avg('comfort')} icon="◇" hint="Self-reported · /10"/></div>
        <div className="content-grid"><section className="panel"><div className="panel-head"><div><div className="eyebrow">AVAILABLE STIMULI</div><h3>Explore the sound library</h3></div><button className="text-button" onClick={() => setPage('laboratory')}>Open lab ↗</button></div><div className="stimulus-list">{CONDITIONS.map(c=><div className="stimulus-row" key={c.id}><div className={`stimulus-icon ${c.id}`}>{c.id==='tone'?'∿':c.id==='binaural'?'◖':c.id==='nature'?'⌁':c.id==='modulated'?'〰':'≋'}</div><div className="stimulus-info"><b>{c.name}</b><span>{c.detail}</span></div><button className={`play-mini ${active===c.kind?'playing':''}`} onClick={()=>active===c.kind?stopAudio():play(c.kind)}>{active===c.kind?'Ⅱ':'▶'}</button></div>)}</div></section>
        <section className="panel"><div className="panel-head"><div><div className="eyebrow">RECENT ACTIVITY</div><h3>Latest responses</h3></div><button className="text-button" onClick={()=>setPage('analytics')}>View data ↗</button></div>{records.length===0?<EmptyState title="No research records yet" text="Complete an experiment or test a sound in the acoustic lab. Your responses will appear here."/>:<div className="recent-list">{records.slice(0,5).map(r=><div className="recent-row" key={r.id}><div className="recent-dot"/><div className="recent-info"><b>{r.conditionName}</b><span>{r.participantCode} · {fmtDate(r.completedAt)}</span></div><strong>{r.relaxation}/10 <small>relax</small></strong></div>)}</div>}</section></div>
        <div className="notice"><span>ⓘ</span><div><b>Research prototype, not a medical device.</b><p>Ratings describe personal experience only. The application does not measure brainwaves, diagnose conditions, or establish that a sound causes a particular mental state.</p></div></div>
      </>}

      {page === 'laboratory' && <div className="lab-layout"><section className="panel lab-main"><div className="panel-head"><div><div className="eyebrow">STIMULUS GENERATOR</div><h3>Build an auditory condition</h3></div><span className="live-chip"><i/> WEB AUDIO</span></div><div className="visualizer"><div className="visualizer-grid"/><div className="visualizer-wave">{Array.from({length:50},(_,i)=><i key={i} style={{height:`${active?15+Math.abs(Math.sin(i*.36)*50+Math.cos(i*.15)*25):5+Math.abs(Math.sin(i*.5)*8)}px`}}/>)}</div><div className="visualizer-meta"><span>{active ? `PLAYING / ${active.toUpperCase()}` : 'SIGNAL STANDBY'}</span><span>{frequency} HZ · {waveform.toUpperCase()}</span></div></div><div className="control-section"><div className="control-label"><div><b>Sound type</b><span>Select a stimulus category</span></div></div><div className="sound-grid">{CONDITIONS.map(c=><button key={c.id} className={`sound-option ${active===c.kind?'active':''}`} onClick={()=>active===c.kind?stopAudio():play(c.kind)}><span className="sound-symbol">{c.id==='tone'?'∿':c.id==='binaural'?'◖':c.id==='nature'?'⌁':c.id==='modulated'?'〰':'≋'}</span><b>{c.short}</b><small>{c.kind==='tone'?'Oscillator':c.kind==='binaural'?'Stereo tones':c.kind==='nature'?'Synthetic ambience':c.kind==='modulated'?'Amplitude mod.':'Noise signal'}</small></button>)}</div></div>
        <div className="control-section"><div className="control-label"><div><b>Frequency controls</b><span>Applied to relevant stimulus types</span></div><span className="value-badge">{frequency} Hz</span></div><input type="range" min="80" max="1000" step="10" value={frequency} onChange={e=>setFrequency(Number(e.target.value))}/><div className="range-labels"><span>80 Hz</span><span>1,000 Hz</span></div><div className="field-row"><label>Waveform<select value={waveform} onChange={e=>setWaveform(e.target.value)}><option value="sine">Sine</option><option value="square">Square</option><option value="triangle">Triangle</option><option value="sawtooth">Sawtooth</option></select></label><label>Binaural difference<select value={beat} onChange={e=>setBeat(Number(e.target.value))}>{[4,6,8,10,12,15,20].map(v=><option key={v} value={v}>{v} Hz</option>)}</select></label><label>Modulation rate<select value={modulation} onChange={e=>setModulation(Number(e.target.value))}>{[1,2,3,4,5,6,8,10].map(v=><option key={v} value={v}>{v} Hz</option>)}</select></label></div></div>
        <div className="control-section volume-control"><div className="control-label"><div><b>Output level</b><span>Conservative software gain cap: 20%</span></div><span className="value-badge">{volume}%</span></div><input type="range" min="0" max="20" value={volume} onChange={e=>changeVolume(Number(e.target.value))}/><div className="range-labels"><span>Muted</span><span>Software cap</span></div></div><div className="lab-actions"><button className="btn-primary" onClick={()=>active?stopAudio():play('tone')}>{active?'Stop playback':'▶ Play selected tone'}</button><button className="btn-ghost" onClick={stopAudio}>Stop all audio</button></div><div className="notice compact"><span>⚠</span><div><b>Safe listening reminder</b><p>Begin at a low device volume. Stop if you notice discomfort, dizziness, headache, or ringing. The software gain cap does not guarantee a safe decibel level across headphones.</p></div></div></section>
        <aside className="panel lab-aside"><div className="eyebrow">STIMULUS NOTES</div><h3>What are you hearing?</h3>{CONDITIONS.map(c=><div className="note-item" key={c.id}><b>{c.name}</b><p>{c.detail}</p></div>)}<div className="aside-callout"><b>About binaural beats</b><p>They require stereo headphones. The selected beat difference is an acoustic property—not a measurement or guarantee of brainwave activity.</p></div></aside></div>}

      {page === 'experimentSetup' && <div className="setup-layout"><section className="panel setup-panel"><div className="eyebrow">NEW WITHIN-PERSON SESSION</div><h2>Set up your experiment.</h2><p className="lead">Each participant experiences the same set of sound categories in a randomized order. After each condition, record subjective ratings.</p><div className="form-group"><label>Participant code <span className="optional">Optional · use an anonymous code</span></label><input className="text-input" value={participantCode} onChange={e=>setParticipantCode(e.target.value)} placeholder="e.g. P-001" maxLength={24}/></div><div className="form-group"><label>Exposure duration per condition</label><div className="duration-options">{[20,30,45,60].map(v=><button key={v} className={duration===v?'chosen':''} onClick={()=>setDuration(v)}>{v}<small>sec</small></button>)}</div><span className="field-hint">A short prototype exposure. Participants may stop at any time.</span></div><div className="form-group"><label>Included sound conditions</label><div className="included-conditions">{CONDITIONS.map(c=><div key={c.id}><span className="checkmark">✓</span><span><b>{c.name}</b><small>{c.detail}</small></span></div>)}</div></div><label className="consent-check"><input type="checkbox" checked={consented} onChange={e=>setConsented(e.target.checked)}/><span>I understand this is a non-clinical auditory perception demonstration. Participation is voluntary; I can stop at any time. I will use a low listening level and stop if uncomfortable. I understand responses are stored locally in this browser.</span></label><button className="btn-primary full" disabled={!consented} onClick={beginExperiment}>Begin randomized session <span>↗</span></button></section><aside className="panel protocol-panel"><div className="eyebrow">SESSION PROTOCOL</div><h3>What will happen?</h3><div className="protocol-step"><i>01</i><div><b>Baseline & consent</b><p>Review the purpose, confirm voluntary participation, and set the listening level.</p></div></div><div className="protocol-step"><i>02</i><div><b>Six audio conditions</b><p>Each stimulus is played for the selected duration.</p></div></div><div className="protocol-step"><i>03</i><div><b>Perception questionnaire</b><p>Rate five dimensions from 0 to 10 after each sound.</p></div></div><div className="protocol-step"><i>04</i><div><b>Response profile</b><p>Review and export the collected results.</p></div></div><div className="protocol-warning"><b>Important research note</b><p>This is a feasibility prototype, not a validated psychological instrument or clinical experiment. For formal human-participant research, obtain instructor/institutional ethics guidance before recruitment or data collection.</p></div></aside></div>}

      {page === 'experiment' && currentCondition && <div className="experiment-layout"><section className="panel experiment-panel"><div className="experiment-progress"><span>SESSION {sessionId}</span><span>CONDITION {step+1} OF {order.length}</span></div><div className="progress-track"><i style={{width:`${((step+1)/order.length)*100}%`}}/></div><div className="condition-center"><div className={`big-stimulus ${currentCondition.id}`}>{currentCondition.id==='tone'?'∿':currentCondition.id==='binaural'?'◖':currentCondition.id==='nature'?'⌁':currentCondition.id==='modulated'?'〰':'≋'}</div><div className="eyebrow">CURRENT AUDITORY CONDITION</div><h2>{currentCondition.name}</h2><p>{currentCondition.detail}</p><div className="timer-display">{String(Math.floor(timer/60)).padStart(2,'0')}:{String(timer%60).padStart(2,'0')}</div>{playingExperiment?<button className="btn-danger" onClick={stopCondition}>■ Stop stimulus</button>:<button className="btn-primary" onClick={startCondition}>▶ Play condition · {duration}s</button>}<div className="field-hint">When playback ends, complete the questionnaire below. You can stop early.</div></div><div className="questionnaire"><div className="panel-head"><div><div className="eyebrow">SUBJECTIVE RESPONSE</div><h3>How did you experience this sound?</h3></div><span className="scale-tag">0 = not at all · 10 = extremely</span></div>{Object.entries({relaxation:'I felt relaxed.',alertness:'I felt alert.',focus:'I could maintain my attention.',comfort:'The sound felt comfortable.',absorption:'I felt absorbed in the listening experience.'}).map(([key,label])=><div className="rating-row" key={key}><label>{label}</label><div className="rating-buttons">{Array.from({length:11},(_,i)=><button key={i} className={ratings[key]===i?'rated':''} onClick={()=>setRatings(r=>({...r,[key]:i}))}>{i}</button>)}</div></div>)}<label className="note-label">Optional observation<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Describe anything you noticed. Avoid entering identifying or sensitive personal information." rows="3" maxLength={500}/></label><button className="btn-primary full" disabled={playingExperiment} onClick={saveResponse}>{step===order.length-1?'Save response & finish session':'Save response & continue →'}</button>{playingExperiment&&<div className="field-hint centered">Stop the audio before saving your response.</div>}</div></section><aside className="panel session-aside"><div className="eyebrow">SESSION SEQUENCE</div><h3>Randomized conditions</h3>{order.map((c,i)=><div className={`sequence-row ${i===step?'current':i<step?'done':''}`} key={c.id}><span>{i<step?'✓':String(i+1).padStart(2,'0')}</span><div><b>{c.short}</b><small>{i<step?'Response saved':i===step?'Current condition':'Upcoming'}</small></div></div>)}<div className="protocol-warning"><b>Take a break if needed</b><p>Stop immediately if any sound feels uncomfortable. There is no requirement to finish all conditions.</p></div></aside></div>}

      {page === 'complete' && <section className="panel complete-panel"><div className="complete-icon">✓</div><div className="eyebrow">SESSION SAVED</div><h2>Experiment completed.</h2><p>Your responses have been saved locally in this browser. You can review the individual condition ratings in the research data dashboard.</p><div className="complete-stats"><div><b>{order.length || CONDITIONS.length}</b><span>Conditions attempted</span></div><div><b>{records.filter(r=>r.sessionId===sessionId).length}</b><span>Saved responses</span></div><div><b>{sessionId}</b><span>Session reference</span></div></div><div className="hero-actions"><button className="btn-primary" onClick={()=>setPage('analytics')}>View research data ↗</button><button className="btn-ghost" onClick={()=>setPage('experimentSetup')}>Start another session</button></div></section>}

      {page === 'analytics' && <><div className="metric-grid"><Metric label="Total responses" value={records.length} icon="▤" hint="Saved in this browser"/><Metric label="Unique sessions" value={new Set(records.map(r=>r.sessionId)).size} icon="◎" hint="Experimental runs"/><Metric label="Mean relaxation" value={avg('relaxation')} icon="≈" hint="0–10 self-report"/><Metric label="Mean focus" value={avg('focus')} icon="⌖" hint="0–10 self-report"/></div><section className="panel data-panel"><div className="panel-head"><div><div className="eyebrow">CONDITION COMPARISON</div><h3>Average subjective ratings</h3><p className="muted small">Descriptive averages across all saved responses; interpret cautiously when sample sizes differ.</p></div><button className="btn-secondary" onClick={exportCsv} disabled={!records.length}>↓ Export CSV</button></div>{records.length===0?<EmptyState title="No data available" text="Complete an experiment to generate your first response profile."/>:<div className="chart-table">{conditionCounts.map(c=>{const rs=records.filter(r=>r.conditionId===c.id);if(!rs.length)return null;const mean=k=>rs.reduce((s,r)=>s+Number(r[k]),0)/rs.length;return <div className="chart-row" key={c.id}><div className="chart-name"><b>{c.name}</b><small>{rs.length} response{rs.length===1?'':'s'}</small></div><div className="bars">{[['Relax',mean('relaxation')],['Focus',mean('focus')],['Comfort',mean('comfort')]].map(([name,val])=><div className="bar-line" key={name}><span>{name}</span><div className="bar-bg"><i style={{width:`${val*10}%`}}/></div><b>{val.toFixed(1)}</b></div>)}</div></div>})}</div>}</section><section className="panel records-panel"><div className="panel-head"><div><div className="eyebrow">RAW RESPONSE LOG</div><h3>Research records</h3></div><button className="text-button danger-text" onClick={clearData} disabled={!records.length}>Delete all local data</button></div>{records.length===0?<p className="muted">No saved responses.</p>:<div className="table-wrap"><table><thead><tr><th>Condition</th><th>Participant</th><th>Relax</th><th>Alert</th><th>Focus</th><th>Comfort</th><th>Absorb</th><th>Completed</th></tr></thead><tbody>{records.map(r=><tr key={r.id}><td><b>{r.conditionName}</b></td><td>{r.participantCode}</td><td>{r.relaxation}</td><td>{r.alertness}</td><td>{r.focus}</td><td>{r.comfort}</td><td>{r.absorption}</td><td>{fmtDate(r.completedAt)}</td></tr>)}</tbody></table></div>}</section><div className="notice"><span>ⓘ</span><div><b>Data interpretation</b><p>These are descriptive self-reports, not evidence of treatment effectiveness, brainwave entrainment, or causal effects. Do not pool participants as if ratings were objective clinical measurements.</p></div></div></>}
      <footer className="footer"><span>RESONANCE X · AUDITORY RESEARCH PROTOTYPE</span><span>Built for exploratory educational use · v0.1.0</span></footer>
    </main>
  </div>;
}

function Metric({label,value,icon,hint}) { return <div className="metric-card"><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{hint}</small></div>; }
function EmptyState({title,text}) { return <div className="empty-state"><div>∿</div><b>{title}</b><p>{text}</p></div>; }

export default App;
