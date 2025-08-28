import React, { useState, useEffect, useRef, useCallback } from 'react';

interface LogEntry {
  timestamp: string;
  pid: string;
  tid: string;
  level: string;
  tag: string;
  message: string;
  raw: string;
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

  const logOutputRef = useRef<HTMLDivElement>(null);
  const maxLogs = 10000;

  const parseLogLine = useCallback((line: string): LogEntry => {
    const logRegex = /^(\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEF])\s+([^:]+):\s*(.*)$/;
    const match = line.match(logRegex);

    if (match) {
      return {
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
      timestamp: '',
      pid: '',
      tid: '',
      level: 'I',
      tag: 'Unknown',
      message: line,
      raw: line
    };
  }, []);

  const applyFilters = useCallback(() => {
    const filtered = logs.filter(log => {
      const matchesText = !filterText ||
        log.message.toLowerCase().includes(filterText.toLowerCase()) ||
        log.tag.toLowerCase().includes(filterText.toLowerCase());

      const matchesLevel = !logLevelFilter || log.level === logLevelFilter;

      return matchesText && matchesLevel;
    });

    setFilteredLogs(filtered);
  }, [logs, filterText, logLevelFilter]);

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
      });

      return newLogs;
    });

    setLogCount(prev => prev + lines.length);
  }, [parseLogLine]);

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

  const createLogElement = (log: LogEntry, index: number) => {
    const levelClass = {
      'V': 'verbose',
      'D': 'debug',
      'I': 'info',
      'W': 'warning',
      'E': 'error',
      'F': 'fatal'
    }[log.level] || 'info';

    let message = log.message;

    if (filterText && message.toLowerCase().includes(filterText.toLowerCase())) {
      const regex = new RegExp(`(${filterText})`, 'gi');
      message = message.replace(regex, '<span class="highlight">$1</span>');
    }

    return (
      <div key={index} className={`log-line log-${levelClass}`}>
        <span className="log-timestamp">{log.timestamp}</span>
        <span className="log-pid">{log.pid}</span>
        <span className="log-tag">{log.tag}</span>
        <span
          className="log-message"
          dangerouslySetInnerHTML={{ __html: message }}
        />
      </div>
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
        </div>
        <div className="toolbar-right">
          <div className="filter-container">
            <input
              type="text"
              placeholder="Filter logs..."
              className="filter-input"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
            <select
              className="log-level-filter"
              value={logLevelFilter}
              onChange={(e) => setLogLevelFilter(e.target.value)}
            >
              <option value="">All Levels</option>
              <option value="V">Verbose</option>
              <option value="D">Debug</option>
              <option value="I">Info</option>
              <option value="W">Warning</option>
              <option value="E">Error</option>
              <option value="F">Fatal</option>
            </select>
          </div>
          <div className="status-indicator">
            <span>{statusText}</span>
            <div className={`status-dot status-${statusIndicator}`}></div>
          </div>
        </div>
      </header>

      <main className="log-container">
        <div
          ref={logOutputRef}
          className="log-output"
          onScroll={handleScroll}
        >
          {filteredLogs.slice(-1000).map((log, index) =>
            createLogElement(log, index)
          )}
        </div>
      </main>

      <footer className="footer">
        <div className="footer-left">
          <span>{logCount} lines</span>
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
