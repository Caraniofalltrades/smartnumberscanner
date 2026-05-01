import { useState, useRef, useCallback, useEffect } from "react";

const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";

const COUNTRY_CODES = {
  KE: { code: "+254", name: "Kenya", pattern: /^(?:\+?254|0)(7\d{8}|1\d{8})$/ },
  UG: { code: "+256", name: "Uganda", pattern: /^(?:\+?256|0)(7\d{8})$/ },
  TZ: { code: "+255", name: "Tanzania", pattern: /^(?:\+?255|0)(7\d{8})$/ },
  NG: { code: "+234", name: "Nigeria", pattern: /^(?:\+?234|0)(7\d{9}|8\d{9}|9\d{9})$/ },
  ZA: { code: "+27", name: "South Africa", pattern: /^(?:\+?27|0)(6\d{8}|7\d{8}|8\d{8})$/ },
};

function normalizeNumber(raw, countryCode = "KE") {
  const digits = raw.replace(/[\s\-\(\)\.]/g, "");
  const cc = COUNTRY_CODES[countryCode];
  if (!cc) return null;
  const prefix = cc.code.replace("+", "");
  if (/^\+/.test(digits)) {
    if (digits.startsWith(cc.code)) return digits;
    return null;
  }
  if (digits.startsWith("00" + prefix)) return "+" + digits.slice(2);
  if (digits.startsWith(prefix) && digits.length === prefix.length + 9) return "+" + digits;
  if (digits.startsWith("0") && digits.length >= 9 && digits.length <= 11)
    return cc.code + digits.slice(1);
  return null;
}

function validateNumber(normalized, countryCode = "KE") {
  if (!normalized) return false;
  const cc = COUNTRY_CODES[countryCode];
  if (!cc) return false;
  return cc.pattern.test(normalized);
}

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}

const VIEWS = { DASHBOARD: "dashboard", SCANNER: "scanner", CONTACTS: "contacts", EXPORT: "export", HISTORY: "history" };

const NavIcon = ({ view }) => {
  const icons = {
    dashboard: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" w="7" h="7"/><rect x="14" y="3" w="7" h="7"/><rect x="3" y="14" w="7" h="7"/><rect x="14" y="14" w="7" h="7"/></svg>,
    scanner: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 9V5a2 2 0 0 1 2-2h4M15 3h4a2 2 0 0 1 2 2v4M21 15v4a2 2 0 0 1-2 2h-4M9 21H5a2 2 0 0 1-2-2v-4"/><line x1="7" y1="12" x2="17" y2="12"/></svg>,
    contacts: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
    export: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
    history: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  };
  return icons[view] || null;
};

export default function SmartNumberScanner() {
  const [view, setView] = useState(VIEWS.DASHBOARD);
  const [contacts, setContacts] = useState([]);
  const [scanHistory, setScanHistory] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const [preview, setPreview] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState("KE");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [groupName, setGroupName] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [notification, setNotification] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);

  const notify = (msg, type = "success") => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraActive(true);
    } catch {
      notify("Camera access denied or unavailable.", "error");
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const v = videoRef.current, c = canvasRef.current;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    const dataUrl = c.toDataURL("image/jpeg", 0.9);
    setPreview(dataUrl);
    setImageData(dataUrl.split(",")[1]);
    stopCamera();
  };

  const handleFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target.result;
      setPreview(result);
      setImageData(result.split(",")[1]);
    };
    reader.readAsDataURL(file);
  };

  const onDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && (file.type.startsWith("image/") || file.type === "application/pdf")) handleFile(file);
  };

  const processImage = async () => {
    if (!imageData) return notify("Please upload or capture an image first.", "error");
    setScanning(true);
    setScanProgress("Sending image to AI for analysis...");
    try {
      setScanProgress("Detecting phone numbers with AI vision...");
      const resp = await fetch(ANTHROPIC_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageData } },
              { type: "text", text: `You are an expert OCR system specialized in extracting phone numbers from images of paper documents, notebooks, registers, or logbooks. 

Analyze this image carefully and extract ALL phone numbers you can find, including:
- Handwritten numbers
- Printed numbers
- Numbers in tables or lists
- Numbers with various formats (with/without country codes, spaces, dashes, brackets)

For each phone number found, also extract any associated name if visible nearby.

Respond ONLY with a JSON array. No other text. Format:
[
  {"raw": "0712345678", "name": "John Doe"},
  {"raw": "+254 723 456 789", "name": ""},
  {"raw": "0733-111-222", "name": "Mary Wanjiku"}
]

If no phone numbers are found, return: []

Extract every number you see, even if partially legible. Include country code variants.` }
            ]
          }]
        })
      });
      if (!resp.ok) throw new Error(`API error ${resp.status}`);
      const data = await resp.json();
      setScanProgress("Processing extracted numbers...");
      const textContent = data.content.find(b => b.type === "text")?.text || "[]";
      let extracted = [];
      try {
        const cleaned = textContent.replace(/```json\n?|```\n?/g, "").trim();
        extracted = JSON.parse(cleaned);
      } catch { extracted = []; }

      if (!Array.isArray(extracted) || extracted.length === 0) {
        setScanning(false); setScanProgress("");
        return notify("No phone numbers detected in the image. Try a clearer photo.", "error");
      }

      setScanProgress(`Found ${extracted.length} raw numbers. Validating...`);
      const now = new Date().toISOString();
      const scanId = generateId();
      const scanLabel = groupName || `Scan ${scanHistory.length + 1}`;

      const newContacts = extracted.map(item => {
        const raw = item.raw || "";
        const normalized = normalizeNumber(raw, selectedCountry);
        const valid = validateNumber(normalized, selectedCountry);
        return {
          id: generateId(), raw, name: item.name || "", normalized: normalized || raw,
          valid, status: valid ? "valid" : "invalid", scanId, scanLabel,
          scannedAt: now, country: selectedCountry, edited: false,
        };
      });

      const existingNums = new Set(contacts.map(c => c.normalized));
      const processed = newContacts.map(c => ({
        ...c,
        status: !c.valid ? "invalid" : existingNums.has(c.normalized) ? "duplicate" : "valid",
      }));

      const dupeMap = {};
      const finalContacts = processed.map(c => {
        if (c.status === "valid") {
          if (dupeMap[c.normalized]) return { ...c, status: "duplicate" };
          dupeMap[c.normalized] = true;
        }
        return c;
      });

      setContacts(prev => [...prev, ...finalContacts]);
      setScanHistory(prev => [{
        id: scanId, label: scanLabel, scannedAt: now,
        total: finalContacts.length,
        valid: finalContacts.filter(c => c.status === "valid").length,
        invalid: finalContacts.filter(c => c.status === "invalid").length,
        duplicates: finalContacts.filter(c => c.status === "duplicate").length,
        country: selectedCountry,
      }, ...prev]);
      setScanning(false); setScanProgress("");
      notify(`Scan complete! Found ${finalContacts.filter(c => c.status === "valid").length} valid numbers.`);
      setView(VIEWS.CONTACTS);
      setPreview(null); setImageData(null); setGroupName("");
    } catch (err) {
      setScanning(false); setScanProgress("");
      notify(`Scan failed: ${err.message}`, "error");
    }
  };

  const deleteContact = (id) => setContacts(prev => prev.filter(c => c.id !== id));

  const saveEdit = (id, updates) => {
    setContacts(prev => prev.map(c => c.id === id ? { ...c, ...updates, edited: true } : c));
    setEditingContact(null);
    notify("Contact updated.");
  };

  const exportCSV = (subset) => {
    const data = subset || contacts.filter(c => c.status === "valid");
    if (!data.length) return notify("No valid contacts to export.", "error");
    const rows = [["Name", "Phone (International)", "Raw", "Status", "Group", "Scanned At"]];
    data.forEach(c => rows.push([c.name, c.normalized, c.raw, c.status, c.scanLabel, new Date(c.scannedAt).toLocaleString()]));
    const csv = rows.map(r => r.map(v => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "contacts_export.csv"; a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${data.length} contacts.`);
  };

  const generateWhatsAppLink = (number) => {
    const clean = number.replace(/[^+\d]/g, "").replace(/^\+/, "");
    return `https://wa.me/${clean}`;
  };

  const filteredContacts = contacts.filter(c => {
    const matchSearch = !searchTerm || c.normalized.includes(searchTerm) || c.name.toLowerCase().includes(searchTerm.toLowerCase()) || c.scanLabel.toLowerCase().includes(searchTerm.toLowerCase());
    const matchFilter = filterStatus === "all" || c.status === filterStatus;
    return matchSearch && matchFilter;
  });

  const stats = {
    total: contacts.length,
    valid: contacts.filter(c => c.status === "valid").length,
    invalid: contacts.filter(c => c.status === "invalid").length,
    duplicates: contacts.filter(c => c.status === "duplicate").length,
    scans: scanHistory.length,
  };

  const bg = darkMode ? "#0f1117" : "#f8f9fc";
  const surface = darkMode ? "#1a1d24" : "#ffffff";
  const surfaceAlt = darkMode ? "#13161e" : "#f0f2f8";
  const border = darkMode ? "#2a2d38" : "#e4e7f0";
  const text = darkMode ? "#e8eaf0" : "#1a1d2e";
  const textMuted = darkMode ? "#6b7280" : "#8892a4";
  const accent = "#10b981";
  const accentDark = "#059669";
  const danger = "#ef4444";
  const warning = "#f59e0b";

  const badgeColor = (status) => ({
    valid: { bg: darkMode ? "#064e3b" : "#d1fae5", color: "#10b981" },
    invalid: { bg: darkMode ? "#450a0a" : "#fee2e2", color: "#ef4444" },
    duplicate: { bg: darkMode ? "#451a03" : "#fef3c7", color: "#d97706" },
  }[status] || { bg: border, color: textMuted });

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: bg, fontFamily: "'DM Sans', 'Segoe UI', sans-serif", color: text }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 5px; } ::-webkit-scrollbar-thumb { background: ${border}; border-radius: 4px; }
        .nav-item { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 8px; cursor: pointer; font-size: 13.5px; font-weight: 500; transition: all 0.15s; width: 100%; border: none; text-align: left; }
        .nav-item:hover { background: ${surfaceAlt}; }
        .nav-item.active { background: ${darkMode ? "#064e3b" : "#d1fae5"}; color: ${accent}; }
        .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 8px; border: none; cursor: pointer; font-size: 13px; font-weight: 500; transition: all 0.15s; font-family: inherit; }
        .btn:active { transform: scale(0.97); }
        .btn-primary { background: ${accent}; color: white; }
        .btn-primary:hover { background: ${accentDark}; }
        .btn-ghost { background: transparent; color: ${text}; border: 1px solid ${border}; }
        .btn-ghost:hover { background: ${surfaceAlt}; }
        .btn-danger { background: ${darkMode ? "#450a0a" : "#fee2e2"}; color: ${danger}; }
        .btn-danger:hover { background: ${darkMode ? "#7f1d1d" : "#fecaca"}; }
        .stat-card { background: ${surface}; border: 1px solid ${border}; border-radius: 12px; padding: 20px; flex: 1; min-width: 120px; }
        .input-field { width: 100%; background: ${surfaceAlt}; border: 1px solid ${border}; border-radius: 8px; padding: 9px 12px; color: ${text}; font-size: 13.5px; font-family: inherit; outline: none; transition: border 0.15s; }
        .input-field:focus { border-color: ${accent}; }
        .table-row:hover { background: ${surfaceAlt}; }
        .pill { display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 20px; font-size: 11.5px; font-weight: 600; letter-spacing: 0.3px; }
        .card { background: ${surface}; border: 1px solid ${border}; border-radius: 14px; padding: 24px; }
        .mono { font-family: 'DM Mono', monospace; }
        .spin { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .fade-in { animation: fadeIn 0.3s ease; } @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        select.input-field option { background: ${surface}; }
      `}</style>

      {/* Sidebar */}
      <div style={{ width: 220, background: surface, borderRight: `1px solid ${border}`, display: "flex", flexDirection: "column", padding: "20px 12px", position: "sticky", top: 0, height: "100vh", flexShrink: 0 }}>
        <div style={{ padding: "0 4px 20px", borderBottom: `1px solid ${border}`, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: text }}>NumScan</div>
              <div style={{ fontSize: 10.5, color: textMuted }}>AI Phone Scanner</div>
            </div>
          </div>
        </div>

        {[
          { id: VIEWS.DASHBOARD, label: "Dashboard" },
          { id: VIEWS.SCANNER, label: "Scan Image" },
          { id: VIEWS.CONTACTS, label: "Contacts" },
          { id: VIEWS.EXPORT, label: "Export & Share" },
          { id: VIEWS.HISTORY, label: "Scan History" },
        ].map(item => (
          <button key={item.id} className={`nav-item ${view === item.id ? "active" : ""}`} style={{ color: view === item.id ? accent : text }} onClick={() => setView(item.id)}>
            <NavIcon view={item.id} />
            {item.label}
          </button>
        ))}

        <div style={{ marginTop: "auto", paddingTop: 12, borderTop: `1px solid ${border}` }}>
          <button className="nav-item" style={{ color: textMuted }} onClick={() => setDarkMode(d => !d)}>
            {darkMode ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>}
            {darkMode ? "Light Mode" : "Dark Mode"}
          </button>
          <div style={{ padding: "8px 12px", fontSize: 11, color: textMuted }}>{stats.total} contacts total</div>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, overflowY: "auto", padding: "28px 32px" }}>
        {/* Notification */}
        {notification && (
          <div className="fade-in" style={{ position: "fixed", top: 20, right: 24, zIndex: 999, background: notification.type === "error" ? danger : accent, color: "white", padding: "10px 18px", borderRadius: 10, fontSize: 13.5, fontWeight: 500, boxShadow: "0 4px 16px rgba(0,0,0,0.2)", maxWidth: 320 }}>
            {notification.msg}
          </div>
        )}

        {/* DASHBOARD */}
        {view === VIEWS.DASHBOARD && (
          <div className="fade-in">
            <div style={{ marginBottom: 28 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Dashboard</h1>
              <p style={{ color: textMuted, fontSize: 14 }}>Overview of your scanned phone numbers</p>
            </div>

            <div style={{ display: "flex", gap: 14, marginBottom: 24, flexWrap: "wrap" }}>
              {[
                { label: "Total Scanned", value: stats.total, icon: "📋", color: text },
                { label: "Valid Numbers", value: stats.valid, icon: "✅", color: accent },
                { label: "Invalid", value: stats.invalid, icon: "❌", color: danger },
                { label: "Duplicates", value: stats.duplicates, icon: "⚠️", color: warning },
                { label: "Scans Done", value: stats.scans, icon: "🔍", color: "#6366f1" },
              ].map(s => (
                <div key={s.label} className="stat-card" style={{ minWidth: 130 }}>
                  <div style={{ fontSize: 20, marginBottom: 8 }}>{s.icon}</div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: s.color, fontFamily: "DM Mono, monospace" }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: textMuted, marginTop: 3 }}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Quick actions */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 24 }}>
              <div className="card" style={{ cursor: "pointer" }} onClick={() => setView(VIEWS.SCANNER)}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: darkMode ? "#064e3b" : "#d1fae5", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>Scan New Image</div>
                    <div style={{ fontSize: 12, color: textMuted }}>Upload or capture a photo</div>
                  </div>
                </div>
                <button className="btn btn-primary" style={{ fontSize: 12 }}>Start Scanning →</button>
              </div>
              <div className="card" style={{ cursor: "pointer" }} onClick={() => setView(VIEWS.EXPORT)}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: darkMode ? "#1e1b4b" : "#ede9fe", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>Export Contacts</div>
                    <div style={{ fontSize: 12, color: textMuted }}>{stats.valid} valid contacts ready</div>
                  </div>
                </div>
                <button className="btn btn-ghost" style={{ fontSize: 12 }}>Export CSV →</button>
              </div>
            </div>

            {/* Recent scans */}
            {scanHistory.length > 0 && (
              <div className="card">
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Recent Scans</h3>
                {scanHistory.slice(0, 5).map(h => (
                  <div key={h.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: `1px solid ${border}` }}>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{h.label}</div>
                      <div style={{ fontSize: 12, color: textMuted }}>{new Date(h.scannedAt).toLocaleString()}</div>
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="pill" style={{ background: darkMode ? "#064e3b" : "#d1fae5", color: accent }}>{h.valid} valid</span>
                      {h.invalid > 0 && <span className="pill" style={{ background: darkMode ? "#450a0a" : "#fee2e2", color: danger }}>{h.invalid} invalid</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {contacts.length === 0 && (
              <div className="card" style={{ textAlign: "center", padding: 48 }}>
                <div style={{ fontSize: 48, marginBottom: 12 }}>📱</div>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>No contacts yet</div>
                <div style={{ fontSize: 13.5, color: textMuted, marginBottom: 20 }}>Upload an image of a phone number list to get started</div>
                <button className="btn btn-primary" onClick={() => setView(VIEWS.SCANNER)}>Scan Your First Image →</button>
              </div>
            )}
          </div>
        )}

        {/* SCANNER */}
        {view === VIEWS.SCANNER && (
          <div className="fade-in">
            <div style={{ marginBottom: 24 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Scan Image</h1>
              <p style={{ color: textMuted, fontSize: 14 }}>Upload a photo or use your camera to extract phone numbers using AI</p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 380px", gap: 20 }}>
              <div>
                {/* Upload area */}
                {!cameraActive && (
                  <div
                    onClick={() => !scanning && fileInputRef.current?.click()}
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    style={{
                      border: `2px dashed ${dragOver ? accent : border}`,
                      borderRadius: 14, padding: preview ? 0 : "48px 24px",
                      textAlign: "center", cursor: scanning ? "default" : "pointer",
                      background: dragOver ? (darkMode ? "#064e3b22" : "#d1fae522") : surface,
                      transition: "all 0.2s", overflow: "hidden", marginBottom: 14, minHeight: 220,
                      display: "flex", alignItems: preview ? "stretch" : "center", justifyContent: "center",
                    }}>
                    {preview ? (
                      <img src={preview} alt="Preview" style={{ width: "100%", maxHeight: 380, objectFit: "contain", borderRadius: 12 }} />
                    ) : (
                      <div>
                        <div style={{ fontSize: 44, marginBottom: 12 }}>📄</div>
                        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Drop image here or click to upload</div>
                        <div style={{ fontSize: 12.5, color: textMuted }}>Supports JPG, PNG, PDF — handwritten or printed</div>
                      </div>
                    )}
                    <input ref={fileInputRef} type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
                  </div>
                )}

                {/* Camera view */}
                {cameraActive && (
                  <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", marginBottom: 14, border: `2px solid ${accent}` }}>
                    <video ref={videoRef} autoPlay playsInline style={{ width: "100%", display: "block" }} />
                    <canvas ref={canvasRef} style={{ display: "none" }} />
                    <div style={{ position: "absolute", bottom: 16, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 10 }}>
                      <button className="btn btn-primary" onClick={capturePhoto} style={{ borderRadius: 50, width: 56, height: 56, fontSize: 20, padding: 0 }}>📷</button>
                      <button className="btn btn-ghost" style={{ background: "rgba(0,0,0,0.5)", color: "white", border: "none" }} onClick={stopCamera}>Cancel</button>
                    </div>
                  </div>
                )}

                {/* Camera & action buttons */}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {!cameraActive && !scanning && (
                    <button className="btn btn-ghost" onClick={startCamera}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                      Use Camera
                    </button>
                  )}
                  {preview && !scanning && (
                    <button className="btn btn-ghost" onClick={() => { setPreview(null); setImageData(null); }}>
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Settings panel */}
              <div>
                <div className="card" style={{ marginBottom: 14 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 14 }}>Scan Settings</h3>
                  <div style={{ marginBottom: 14 }}>
                    <label style={{ fontSize: 12, color: textMuted, display: "block", marginBottom: 6 }}>Country / Number Format</label>
                    <select className="input-field" value={selectedCountry} onChange={e => setSelectedCountry(e.target.value)}>
                      {Object.entries(COUNTRY_CODES).map(([k, v]) => (
                        <option key={k} value={k}>{v.name} ({v.code})</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ marginBottom: 20 }}>
                    <label style={{ fontSize: 12, color: textMuted, display: "block", marginBottom: 6 }}>Group / Category Label</label>
                    <input className="input-field" placeholder="e.g. Class 5A Parents, Church Members..." value={groupName} onChange={e => setGroupName(e.target.value)} />
                  </div>

                  <button
                    className="btn btn-primary"
                    style={{ width: "100%", justifyContent: "center", padding: "11px", fontSize: 14, opacity: scanning || !imageData ? 0.7 : 1 }}
                    onClick={processImage}
                    disabled={scanning || !imageData}>
                    {scanning ? (
                      <><svg className="spin" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" opacity=".2"/><path d="M21 12a9 9 0 0 0-9-9"/></svg> Scanning...</>
                    ) : "Extract Phone Numbers →"}
                  </button>

                  {scanProgress && (
                    <div style={{ marginTop: 10, fontSize: 12, color: accent, textAlign: "center" }}>
                      {scanProgress}
                    </div>
                  )}
                </div>

                <div className="card" style={{ fontSize: 12.5, color: textMuted }}>
                  <div style={{ fontWeight: 600, color: text, marginBottom: 8 }}>How it works</div>
                  {["Upload a photo of any paper with phone numbers", "AI (Claude Vision) reads the image and extracts all numbers", "Numbers are validated and formatted to international standard", "Export to CSV or open in WhatsApp"].map((s, i) => (
                    <div key={i} style={{ display: "flex", gap: 8, marginBottom: 7 }}>
                      <span style={{ color: accent, fontWeight: 600, minWidth: 16 }}>{i + 1}.</span>
                      <span>{s}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CONTACTS */}
        {view === VIEWS.CONTACTS && (
          <div className="fade-in">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 }}>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Contacts</h1>
                <p style={{ color: textMuted, fontSize: 14 }}>{filteredContacts.length} of {contacts.length} contacts shown</p>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => exportCSV()}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Export CSV
                </button>
                <button className="btn btn-primary" style={{ fontSize: 12 }} onClick={() => setView(VIEWS.SCANNER)}>+ Scan More</button>
              </div>
            </div>

            {/* Filters */}
            <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
              <input className="input-field" style={{ maxWidth: 240 }} placeholder="Search name or number..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
              <div style={{ display: "flex", gap: 6 }}>
                {["all", "valid", "invalid", "duplicate"].map(s => (
                  <button key={s} className="btn btn-ghost" style={{ fontSize: 12, background: filterStatus === s ? accent : "transparent", color: filterStatus === s ? "white" : text, borderColor: filterStatus === s ? accent : border }}
                    onClick={() => setFilterStatus(s)}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                    {s !== "all" && <span style={{ marginLeft: 4, fontSize: 11, opacity: 0.8 }}>({contacts.filter(c => c.status === s).length})</span>}
                  </button>
                ))}
              </div>
            </div>

            {filteredContacts.length === 0 ? (
              <div className="card" style={{ textAlign: "center", padding: 40 }}>
                <div style={{ fontSize: 36, marginBottom: 10 }}>🔍</div>
                <div style={{ fontSize: 14, color: textMuted }}>{contacts.length === 0 ? "No contacts yet. Scan an image to get started." : "No contacts match your filter."}</div>
              </div>
            ) : (
              <div className="card" style={{ padding: 0, overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: surfaceAlt, borderBottom: `1px solid ${border}` }}>
                      {["Name", "Phone Number", "Raw Input", "Group", "Status", "Actions"].map(h => (
                        <th key={h} style={{ padding: "11px 14px", textAlign: "left", fontSize: 11.5, fontWeight: 600, color: textMuted, textTransform: "uppercase", letterSpacing: "0.5px" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredContacts.map((c, i) => (
                      <tr key={c.id} className="table-row" style={{ borderBottom: i < filteredContacts.length - 1 ? `1px solid ${border}` : "none", background: "transparent" }}>
                        <td style={{ padding: "10px 14px" }}>
                          {editingContact === c.id ? (
                            <input className="input-field" style={{ width: 140 }} defaultValue={c.name} id={`name-${c.id}`} placeholder="Name..." />
                          ) : (
                            <span style={{ fontWeight: 500 }}>{c.name || <span style={{ color: textMuted }}>—</span>}</span>
                          )}
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          {editingContact === c.id ? (
                            <input className="input-field mono" style={{ width: 170 }} defaultValue={c.normalized} id={`num-${c.id}`} />
                          ) : (
                            <span className="mono" style={{ fontSize: 13 }}>{c.normalized}</span>
                          )}
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <span className="mono" style={{ fontSize: 12, color: textMuted }}>{c.raw}</span>
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <span style={{ fontSize: 12, color: textMuted }}>{c.scanLabel}</span>
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <span className="pill" style={{ background: badgeColor(c.status).bg, color: badgeColor(c.status).color }}>
                            {c.status}
                          </span>
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <div style={{ display: "flex", gap: 6 }}>
                            {editingContact === c.id ? (
                              <>
                                <button className="btn btn-primary" style={{ fontSize: 11, padding: "4px 10px" }}
                                  onClick={() => saveEdit(c.id, { name: document.getElementById(`name-${c.id}`)?.value, normalized: document.getElementById(`num-${c.id}`)?.value })}>
                                  Save
                                </button>
                                <button className="btn btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} onClick={() => setEditingContact(null)}>Cancel</button>
                              </>
                            ) : (
                              <>
                                {c.status === "valid" && (
                                  <a href={generateWhatsAppLink(c.normalized)} target="_blank" rel="noreferrer"
                                    style={{ display: "inline-flex", alignItems: "center", gap: 4, background: darkMode ? "#064e3b" : "#d1fae5", color: accent, border: "none", borderRadius: 6, padding: "4px 9px", fontSize: 11.5, fontWeight: 600, textDecoration: "none", cursor: "pointer" }}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill={accent}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                                    Chat
                                  </a>
                                )}
                                <button className="btn btn-ghost" style={{ fontSize: 11, padding: "4px 9px" }} onClick={() => setEditingContact(c.id)}>Edit</button>
                                <button className="btn btn-danger" style={{ fontSize: 11, padding: "4px 9px" }} onClick={() => deleteContact(c.id)}>Del</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* EXPORT */}
        {view === VIEWS.EXPORT && (
          <div className="fade-in">
            <div style={{ marginBottom: 24 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Export & Share</h1>
              <p style={{ color: textMuted, fontSize: 14 }}>Export your contacts or share via WhatsApp</p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
              <div className="card">
                <div style={{ fontSize: 28, marginBottom: 10 }}>📊</div>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Export Valid Contacts (CSV)</h3>
                <p style={{ fontSize: 12.5, color: textMuted, marginBottom: 14 }}>Download all {stats.valid} valid contacts as a CSV file compatible with Google Contacts, Excel, and CRM tools.</p>
                <button className="btn btn-primary" onClick={() => exportCSV()} style={{ width: "100%", justifyContent: "center" }}>Download CSV</button>
              </div>
              <div className="card">
                <div style={{ fontSize: 28, marginBottom: 10 }}>💬</div>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>WhatsApp Group Workflow</h3>
                <p style={{ fontSize: 12.5, color: textMuted, marginBottom: 14 }}>Export contact list then add to WhatsApp groups manually. Individual chat links available in the Contacts tab.</p>
                <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center" }} onClick={() => { exportCSV(); notify("CSV exported. Import into your phone contacts, then create a WhatsApp group."); }}>Export for WhatsApp</button>
              </div>
            </div>

            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Export by Group</h3>
              {[...new Set(contacts.map(c => c.scanLabel))].length === 0 ? (
                <div style={{ color: textMuted, fontSize: 13 }}>No scan groups yet.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[...new Set(contacts.map(c => c.scanLabel))].map(label => {
                    const group = contacts.filter(c => c.scanLabel === label);
                    const validGroup = group.filter(c => c.status === "valid");
                    return (
                      <div key={label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", background: surfaceAlt, borderRadius: 10 }}>
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 500 }}>{label}</div>
                          <div style={{ fontSize: 12, color: textMuted }}>{validGroup.length} valid of {group.length} total</div>
                        </div>
                        <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => exportCSV(validGroup)}>Export Group</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card" style={{ marginTop: 16, background: darkMode ? "#1a2a1a" : "#f0fdf4", border: `1px solid ${darkMode ? "#064e3b" : "#bbf7d0"}` }}>
              <h4 style={{ fontSize: 13.5, fontWeight: 600, color: accent, marginBottom: 8 }}>WhatsApp Group Invite Guide</h4>
              <div style={{ fontSize: 12.5, color: darkMode ? "#6ee7b7" : "#065f46", lineHeight: 1.7 }}>
                <p>1. Export contacts as CSV using the button above</p>
                <p>2. Import CSV into your phone's Contacts app (Google Contacts / iCloud)</p>
                <p>3. Open WhatsApp → New Group → Add participants</p>
                <p>4. Use individual chat links in the Contacts tab for direct messages</p>
                <p style={{ marginTop: 8, fontStyle: "italic", opacity: 0.8 }}>Note: This app does not automate WhatsApp group additions to comply with WhatsApp's Terms of Service.</p>
              </div>
            </div>
          </div>
        )}

        {/* HISTORY */}
        {view === VIEWS.HISTORY && (
          <div className="fade-in">
            <div style={{ marginBottom: 24 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Scan History</h1>
              <p style={{ color: textMuted, fontSize: 14 }}>{scanHistory.length} scans performed</p>
            </div>
            {scanHistory.length === 0 ? (
              <div className="card" style={{ textAlign: "center", padding: 48 }}>
                <div style={{ fontSize: 40, marginBottom: 10 }}>📂</div>
                <div style={{ fontSize: 14, color: textMuted }}>No scans yet. Start by scanning an image.</div>
                <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setView(VIEWS.SCANNER)}>Scan Now →</button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {scanHistory.map(h => (
                  <div key={h.id} className="card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{h.label}</div>
                        <div style={{ fontSize: 12, color: textMuted, marginBottom: 12 }}>{new Date(h.scannedAt).toLocaleString()} · {COUNTRY_CODES[h.country]?.name}</div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <span className="pill" style={{ background: surfaceAlt, color: text }}>Total: {h.total}</span>
                          <span className="pill" style={{ background: darkMode ? "#064e3b" : "#d1fae5", color: accent }}>Valid: {h.valid}</span>
                          {h.invalid > 0 && <span className="pill" style={{ background: darkMode ? "#450a0a" : "#fee2e2", color: danger }}>Invalid: {h.invalid}</span>}
                          {h.duplicates > 0 && <span className="pill" style={{ background: darkMode ? "#451a03" : "#fef3c7", color: warning }}>Dupes: {h.duplicates}</span>}
                        </div>
                      </div>
                      <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => {
                        setFilterStatus("all");
                        setSearchTerm(h.label);
                        setView(VIEWS.CONTACTS);
                      }}>View Contacts →</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
