import React, { useState, useEffect, useRef, useCallback } from 'react';

interface LogEntry {
  timestamp: string;
  pid: string;
  tid: string;
  level: string;
  tag: string;
  message: string;
  raw: string;
  id?: string;
}

interface FilterPill {
  id: string;
  text: string;
}

interface CrashEntry {
  id: string;
  timestamp: string;
  type: 'crash' | 'anr' | 'exception';
  title: string;
  logs: LogEntry[];
  stackTrace: string;
}

interface ElectronAPI {
  startLogcat: () => Promise<void>;
  stopLogcat: () => Promise<void>;
  checkAdb: () => Promise<boolean>;
  onLogcatData: (callback: (data: string) => void) => void;
  onLogcatError: (callback: (error: string) => void) => void;
  onLogcatStatus: (callback: (status: string) => void) => void;
  onClearLogs: (callback: () => void) => void;
  onExportLogs: (callback: () => void) => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

const App: React.FC = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filteredLogs, setFilteredLogs] = useState<LogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [logCount, setLogCount] = useState(0);
  const [filterText, setFilterText] = useState('');
  const [logLevelFilter, setLogLevelFilter] = useState('');
  const [statusText, setStatusText] = useState('Ready');
  const [statusIndicator, setStatusIndicator] = useState('ready');
  const [adbStatus, setAdbStatus] = useState('Checking ADB...');
  const [autoScroll, setAutoScroll] = useState(true);
  
  // New advanced filtering state
  const [filterPills, setFilterPills] = useState<FilterPill[]>([]);
  const [ignorePills, setIgnorePills] = useState<FilterPill[]>([]);
  const [filterMode, setFilterMode] = useState<'AND' | 'OR'>('OR');
  const [tempFilterText, setTempFilterText] = useState('');
  const [tempIgnoreText, setTempIgnoreText] = useState('');
  
  // Crash detection state
  const [crashes, setCrashes] = useState<CrashEntry[]>([]);
  const [showCrashPanel, setShowCrashPanel] = useState(false);
  const [selectedCrash, setSelectedCrash] = useState<CrashEntry | null>(null);

  const logOutputRef = useRef<HTMLDivElement>(null);
  const maxLogs = 10000;

  const parseLogLine = useCallback((line: string): LogEntry => {
    const logRegex = /^(\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEF])\s+([^:]+):\s*(.*)$/;
    const match = line.match(logRegex);

    if (match) {
      return {
        id: `${Date.now()}-${Math.random()}`,
        timestamp: match[1],
        pid: match[2],
        tid: match[3],
        level: match[4],
        tag: match[5],
        message: match[6],
        raw: line
      };
    }

    return {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: '',
      pid: '',
      tid: '',
      level: 'I',
      tag: 'Unknown',
      message: line,
      raw: line
    };
  }, []);

  // Crash detection patterns
  const detectCrash = useCallback((log: LogEntry): CrashEntry | null => {
    const message = log.message.toLowerCase();
    const tag = log.tag.toLowerCase();
    
    // ANR detection
    if (message.includes('anr') || message.includes('application not responding') || 
        tag.includes('anr') || message.includes('input dispatching timed out')) {
      return {
        id: `crash-${Date.now()}-${Math.random()}`,
        timestamp: log.timestamp,
        type: 'anr',
        title: `ANR in ${log.tag}`,
        logs: [log],
        stackTrace: log.message
      };
    }
    
    // Crash detection
    if (message.includes('fatal exception') || message.includes('crash') ||
        message.includes('segmentation fault') || message.includes('sigsegv') ||
        tag.includes('crash') || message.includes('native crash')) {
      return {
        id: `crash-${Date.now()}-${Math.random()}`,
        timestamp: log.timestamp,
        type: 'crash',
        title: `Crash in ${log.tag}`,
        logs: [log],
        stackTrace: log.message
      };
    }
    
    // Exception detection
    if (message.includes('exception') && (message.includes('uncaught') || 
        message.includes('unhandled') || log.level === 'E' || log.level === 'F')) {
      return {
        id: `crash-${Date.now()}-${Math.random()}`,
        timestamp: log.timestamp,
        type: 'exception',
        title: `Exception in ${log.tag}`,
        logs: [log],
        stackTrace: log.message
      };
    }
    
    return null;
  }, []);

  // Advanced filtering functions
  const addFilterPill = useCallback((text: string) => {
    if (text.trim() && !filterPills.some(pill => pill.text === text.trim())) {
      const newPill: FilterPill = {
        id: `filter-${Date.now()}-${Math.random()}`,
        text: text.trim()
      };
      setFilterPills(prev => [...prev, newPill]);
      setTempFilterText('');
    }
  }, [filterPills]);

  const removeFilterPill = useCallback((id: string) => {
    setFilterPills(prev => prev.filter(pill => pill.id !== id));
  }, []);

  const addIgnorePill = useCallback((text: string) => {
    if (text.trim() && !ignorePills.some(pill => pill.text === text.trim())) {
      const newPill: FilterPill = {
        id: `ignore-${Date.now()}-${Math.random()}`,
        text: text.trim()
      };
      setIgnorePills(prev => [...prev, newPill]);
      setTempIgnoreText('');
    }
  }, [ignorePills]);

  const removeIgnorePill = useCallback((id: string) => {
    setIgnorePills(prev => prev.filter(pill => pill.id !== id));
  }, []);

  const handleFilterKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && tempFilterText.trim()) {
      addFilterPill(tempFilterText);
    }
  }, [tempFilterText, addFilterPill]);

  const handleIgnoreKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && tempIgnoreText.trim()) {
      addIgnorePill(tempIgnoreText);
    }
  }, [tempIgnoreText, addIgnorePill]);

  const applyFilters = useCallback(() => {
    const filtered = logs.filter(log => {
      // Check ignore patterns first - if any match, exclude the log
      if (ignorePills.length > 0) {
        const shouldIgnore = ignorePills.some(pill => 
          log.message.toLowerCase().includes(pill.text.toLowerCase()) ||
          log.tag.toLowerCase().includes(pill.text.toLowerCase())
        );
        if (shouldIgnore) return false;
      }

      // Legacy text filter
      const matchesText = !filterText ||
        log.message.toLowerCase().includes(filterText.toLowerCase()) ||
        log.tag.toLowerCase().includes(filterText.toLowerCase());

      // Level filter
      const matchesLevel = !logLevelFilter || log.level === logLevelFilter;

      // Advanced pill-based filtering
      let matchesPills = true;
      if (filterPills.length > 0) {
        if (filterMode === 'AND') {
          // All pills must match
          matchesPills = filterPills.every(pill =>
            log.message.toLowerCase().includes(pill.text.toLowerCase()) ||
            log.tag.toLowerCase().includes(pill.text.toLowerCase())
          );
        } else {
          // Any pill can match (OR)
          matchesPills = filterPills.some(pill =>
            log.message.toLowerCase().includes(pill.text.toLowerCase()) ||
            log.tag.toLowerCase().includes(pill.text.toLowerCase())
          );
        }
      }

      return matchesText && matchesLevel && matchesPills;
    });

    setFilteredLogs(filtered);
  }, [logs, filterText, logLevelFilter, filterPills, ignorePills, filterMode]);

  const handleLogcatData = useCallback((data: string) => {
    const lines = data.split('\n').filter(line => line.trim());

    setLogs(prevLogs => {
      const newLogs = [...prevLogs];

      lines.forEach(line => {
        if (newLogs.length >= maxLogs) {
          newLogs.shift();
        }

        const parsedLog = parseLogLine(line);
        newLogs.push(parsedLog);

        // Check for crashes
        const crash = detectCrash(parsedLog);
        if (crash) {
          setCrashes(prevCrashes => {
            // Avoid duplicates by checking if we already have a crash with similar content
            const isDuplicate = prevCrashes.some(existingCrash => 
              existingCrash.stackTrace === crash.stackTrace &&
              Math.abs(new Date(existingCrash.timestamp).getTime() - new Date(crash.timestamp).getTime()) < 5000
            );
            
            if (!isDuplicate) {
              return [...prevCrashes, crash];
            }
            return prevCrashes;
          });
        }
      });

      return newLogs;
    });

    setLogCount(prev => prev + lines.length);
  }, [parseLogLine, detectCrash]);

  const handleLogcatError = useCallback((error: string) => {
    console.error('Logcat error:', error);
    setStatusText(`Error: ${error}`);
    setStatusIndicator('error');

    const errorLog: LogEntry = {
      timestamp: new Date().toLocaleTimeString(),
      pid: '0',
      tid: '0',
      level: 'E',
      tag: 'LogcatViewer',
      message: error,
      raw: `${new Date().toLocaleTimeString()} LogcatViewer: ${error}`
    };

    setLogs(prev => [...prev, errorLog]);
  }, []);

  const handleLogcatStatus = useCallback((status: string) => {
    setStatusText(status);
  }, []);

  const checkAdbStatus = useCallback(async () => {
    try {
      const isAdbAvailable = await window.electronAPI.checkAdb();
      setAdbStatus(isAdbAvailable ? 'ADB Ready' : 'ADB Not Found');
    } catch (error) {
      setAdbStatus('ADB Check Failed');
    }
  }, []);

  const startLogcat = async () => {
    try {
      await window.electronAPI.startLogcat();
      setIsRunning(true);
      setStatusIndicator('running');
    } catch (error) {
      handleLogcatError(`Failed to start logcat: ${(error as Error).message}`);
    }
  };

  const stopLogcat = async () => {
    try {
      await window.electronAPI.stopLogcat();
      setIsRunning(false);
      setStatusIndicator('ready');
    } catch (error) {
      handleLogcatError(`Failed to stop logcat: ${(error as Error).message}`);
    }
  };

  const clearLogs = () => {
    setLogs([]);
    setFilteredLogs([]);
    setLogCount(0);
  };

  const exportLogs = () => {
    if (filteredLogs.length === 0) {
      alert('No logs to export');
      return;
    }

    const logText = filteredLogs.map(log => log.raw).join('\n');
    const blob = new Blob([logText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `logcat_${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleScroll = () => {
    if (logOutputRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = logOutputRef.current;
      setAutoScroll(scrollTop + clientHeight >= scrollHeight - 10);
    }
  };

  const formatMessage = useCallback((message: string): string => {
    let formatted = message;

    // Apply filter highlighting first
    if (filterText && message.toLowerCase().includes(filterText.toLowerCase())) {
      const regex = new RegExp(`(${filterText})`, 'gi');
      formatted = formatted.replace(regex, '<span class="highlight">$1</span>');
    }

    // File paths (Unix and Windows style)
    formatted = formatted.replace(
      /([\/\\][\w\-\.\/\\]+\.[a-zA-Z0-9]+)/g,
      '<span class="file-path">$1</span>'
    );

    // File names (standalone files with extensions)
    formatted = formatted.replace(
      /\b([\w\-]+\.[a-zA-Z0-9]+)\b/g,
      '<span class="file-name">$1</span>'
    );

    // Key-value patterns (Word: text)
    formatted = formatted.replace(
      /\b([A-Za-z][A-Za-z0-9_]*)\s*:\s*([^,\s][^,]*?)(?=\s*[,\n]|$)/g,
      '<span class="key-value"><span class="key">$1</span>: <span class="value">$2</span></span>'
    );

    // JSON detection and formatting
    const jsonRegex = /(\{[^{}]*\}|\[[^\[\]]*\])/g;
    formatted = formatted.replace(jsonRegex, (match) => {
      try {
        // Try to parse as JSON to validate
        JSON.parse(match);
        return `<span class="json-block">${formatJSON(match)}</span>`;
      } catch {
        return match;
      }
    });

    // XML detection and formatting
    const xmlRegex = /(<[^>]+>.*?<\/[^>]+>|<[^>]+\/>)/g;
    formatted = formatted.replace(xmlRegex, '<span class="xml-block">$1</span>');

    // Parentheses content (not JSON/XML)
    formatted = formatted.replace(
      /\(([^)]+)\)/g,
      (match, content) => {
        if (content.includes('<') || content.includes('{')) return match;
        return `<span class="parentheses">(<span class="paren-content">${content}</span>)</span>`;
      }
    );

    // Bracket content (not JSON/XML)
    formatted = formatted.replace(
      /\[([^\]]+)\]/g,
      (match, content) => {
        if (content.includes('<') || content.includes('{')) return match;
        return `<span class="brackets">[<span class="bracket-content">${content}</span>]</span>`;
      }
    );

    // URLs
    formatted = formatted.replace(
      /(https?:\/\/[^\s]+)/g,
      '<span class="url">$1</span>'
    );

    // Numbers (integers and floats)
    formatted = formatted.replace(
      /\b(\d+\.?\d*)\b/g,
      '<span class="number">$1</span>'
    );

    // Memory addresses and hex values
    formatted = formatted.replace(
      /\b(0x[a-fA-F0-9]+)\b/g,
      '<span class="hex-value">$1</span>'
    );

    // Thread/Process IDs in format [PID:TID]
    formatted = formatted.replace(
      /\[(\d+):(\d+)\]/g,
      '<span class="thread-id">[<span class="pid">$1</span>:<span class="tid">$2</span>]</span>'
    );

    return formatted;
  }, [filterText]);

  const formatJSON = (jsonStr: string): string => {
    try {
      const obj = JSON.parse(jsonStr);
      const formatted = JSON.stringify(obj, null, 2);
      return formatted
        .replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>:')
        .replace(/:\s*"([^"]+)"/g, ': <span class="json-string">"$1"</span>')
        .replace(/:\s*(true|false)/g, ': <span class="json-boolean">$1</span>')
        .replace(/:\s*(\d+\.?\d*)/g, ': <span class="json-number">$1</span>')
        .replace(/:\s*(null)/g, ': <span class="json-null">$1</span>');
    } catch {
      return jsonStr;
    }
  };

  const createLogElement = (log: LogEntry, index: number) => {
    const levelClass = {
      'V': 'verbose',
      'D': 'debug',
      'I': 'info',
      'W': 'warning',
      'E': 'error',
      'F': 'fatal'
    }[log.level] || 'info';

    const formattedMessage = formatMessage(log.message);

    return (
      <tr key={index} className={`log-row log-${levelClass}`}>
        <td className="log-timestamp">{log.timestamp}</td>
        <td className="log-level">
          <span className={`level-badge level-${levelClass}`}>{log.level}</span>
        </td>
        <td className="log-pid">{log.pid}</td>
        <td className="log-tag">{log.tag}</td>
        <td 
          className="log-message"
          dangerouslySetInnerHTML={{ __html: formattedMessage }}
        />
      </tr>
    );
  };

  useEffect(() => {
    checkAdbStatus();

    window.electronAPI.onLogcatData(handleLogcatData);
    window.electronAPI.onLogcatError(handleLogcatError);
    window.electronAPI.onLogcatStatus(handleLogcatStatus);
    window.electronAPI.onClearLogs(clearLogs);
    window.electronAPI.onExportLogs(exportLogs);

    return () => {
      window.electronAPI.removeAllListeners('logcat-data');
      window.electronAPI.removeAllListeners('logcat-error');
      window.electronAPI.removeAllListeners('logcat-status');
      window.electronAPI.removeAllListeners('clear-logs');
      window.electronAPI.removeAllListeners('export-logs');
    };
  }, [handleLogcatData, handleLogcatError, handleLogcatStatus, checkAdbStatus]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  useEffect(() => {
    if (autoScroll && logOutputRef.current) {
      logOutputRef.current.scrollTop = logOutputRef.current.scrollHeight;
    }
  }, [filteredLogs, autoScroll]);

  return (
    <div className="app-container">
      <header className="toolbar">
        <div className="toolbar-left">
          <button
            className="btn btn-primary"
            onClick={startLogcat}
            disabled={isRunning}
          >
            Start Logcat
          </button>
          <button
            className="btn btn-secondary"
            onClick={stopLogcat}
            disabled={!isRunning}
          >
            Stop Logcat
          </button>
          <button className="btn btn-warning" onClick={clearLogs}>
            Clear
          </button>
          <button className="btn btn-info" onClick={exportLogs}>
            Export
          </button>
          <button 
            className={`btn ${showCrashPanel ? 'btn-warning' : 'btn-secondary'}`}
            onClick={() => setShowCrashPanel(!showCrashPanel)}
          >
            Crashes ({crashes.length})
          </button>
        </div>
        <div className="toolbar-right">
          <div className="status-indicator">
            <span>{statusText}</span>
            <div className={`status-dot status-${statusIndicator}`}></div>
          </div>
        </div>
      </header>

      {/* Advanced Filter Section */}
      <div className="filter-section">
        <div className="filter-row">
          <div className="filter-group">
            <label className="filter-label">Filters:</label>
            <div className="filter-mode-toggle">
              <button 
                className={`mode-btn ${filterMode === 'OR' ? 'active' : ''}`}
                onClick={() => setFilterMode('OR')}
              >
                OR
              </button>
              <button 
                className={`mode-btn ${filterMode === 'AND' ? 'active' : ''}`}
                onClick={() => setFilterMode('AND')}
              >
                AND
              </button>
            </div>
            <div className="pill-container">
              {filterPills.map(pill => (
                <div key={pill.id} className="pill filter-pill">
                  <span>{pill.text}</span>
                  <button 
                    className="pill-remove"
                    onClick={() => removeFilterPill(pill.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
              <input
                type="text"
                placeholder="Add filter..."
                className="pill-input"
                value={tempFilterText}
                onChange={(e) => setTempFilterText(e.target.value)}
                onKeyPress={handleFilterKeyPress}
              />
            </div>
          </div>
          
          <div className="filter-group">
            <label className="filter-label">Level:</label>
            <select
              className="log-level-filter"
              value={logLevelFilter}
              onChange={(e) => setLogLevelFilter(e.target.value)}
            >
              <option value="">All</option>
              <option value="V">Verbose</option>
              <option value="D">Debug</option>
              <option value="I">Info</option>
              <option value="W">Warning</option>
              <option value="E">Error</option>
              <option value="F">Fatal</option>
            </select>
          </div>
        </div>

        <div className="filter-row">
          <div className="filter-group">
            <label className="filter-label">Ignore:</label>
            <div className="pill-container">
              {ignorePills.map(pill => (
                <div key={pill.id} className="pill ignore-pill">
                  <span>{pill.text}</span>
                  <button 
                    className="pill-remove"
                    onClick={() => removeIgnorePill(pill.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
              <input
                type="text"
                placeholder="Add ignore pattern..."
                className="pill-input"
                value={tempIgnoreText}
                onChange={(e) => setTempIgnoreText(e.target.value)}
                onKeyPress={handleIgnoreKeyPress}
              />
            </div>
          </div>
          
          <div className="filter-group">
            <label className="filter-label">Legacy:</label>
            <input
              type="text"
              placeholder="Quick filter..."
              className="legacy-filter-input"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="main-content">
        {/* Crash Panel */}
        {showCrashPanel && (
          <div className="crash-panel">
            <div className="crash-panel-header">
              <h3>Crashes & ANRs ({crashes.length})</h3>
              <button 
                className="btn btn-small"
                onClick={() => setCrashes([])}
              >
                Clear All
              </button>
            </div>
            <div className="crash-list">
              {crashes.map(crash => (
                <div 
                  key={crash.id} 
                  className={`crash-item crash-${crash.type} ${selectedCrash?.id === crash.id ? 'selected' : ''}`}
                  onClick={() => setSelectedCrash(selectedCrash?.id === crash.id ? null : crash)}
                >
                  <div className="crash-header">
                    <span className={`crash-badge crash-${crash.type}`}>
                      {crash.type.toUpperCase()}
                    </span>
                    <span className="crash-time">{crash.timestamp}</span>
                  </div>
                  <div className="crash-title">{crash.title}</div>
                  {selectedCrash?.id === crash.id && (
                    <div className="crash-details">
                      <pre className="crash-stack">{crash.stackTrace}</pre>
                    </div>
                  )}
                </div>
              ))}
              {crashes.length === 0 && (
                <div className="no-crashes">No crashes detected</div>
              )}
            </div>
          </div>
        )}

        {/* Log Table */}
        <div className={`log-container ${showCrashPanel ? 'with-crash-panel' : ''}`}>
          <div
            ref={logOutputRef}
            className="log-output"
            onScroll={handleScroll}
          >
            <table className="log-table">
              <thead className="log-header">
                <tr>
                  <th className="col-timestamp">Time</th>
                  <th className="col-level">Level</th>
                  <th className="col-pid">PID</th>
                  <th className="col-tag">Tag</th>
                  <th className="col-message">Message</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.slice(-1000).map((log, index) =>
                  createLogElement(log, index)
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <footer className="footer">
        <div className="footer-left">
          <span>{logCount} lines</span>
          <span>•</span>
          <span>{filteredLogs.length} filtered</span>
          {filterPills.length > 0 && (
            <>
              <span>•</span>
              <span>{filterPills.length} filter{filterPills.length !== 1 ? 's' : ''} ({filterMode})</span>
            </>
          )}
          {ignorePills.length > 0 && (
            <>
              <span>•</span>
              <span>{ignorePills.length} ignore pattern{ignorePills.length !== 1 ? 's' : ''}</span>
            </>
          )}
        </div>
        <div className="footer-right">
          <span style={{ color: adbStatus.includes('Ready') ? '#28a745' : '#dc3545' }}>
            {adbStatus}
          </span>
        </div>
      </footer>
    </div>
  );
};

export default App;
