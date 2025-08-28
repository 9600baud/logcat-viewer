# Logcat Viewer

A lightweight desktop application for viewing Android logcat output, built with Electron. This tool provides a clean, modern interface for monitoring Android device logs with filtering, search, and export capabilities.

## Features

- **Real-time logcat streaming** - View Android device logs in real-time
- **Log level filtering** - Filter by Verbose, Debug, Info, Warning, Error, or Fatal levels
- **Text search** - Search through log messages and tags with highlighting
- **Export functionality** - Export filtered logs to text files
- **Clean UI** - Modern dark theme with syntax highlighting
- **Cross-platform** - Works on Windows, macOS, and Linux
- **Docker support** - Run in containers with VNC access

## Prerequisites

### For Local Development
- Node.js 16 or higher
- Android SDK Platform Tools (for ADB)
- An Android device connected via USB with USB debugging enabled

### For Docker Usage
- Docker and Docker Compose
- Android device connected via USB (for host USB passthrough)

## Installation & Setup

### Local Development

1. **Clone or download the project files**

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Ensure ADB is available:**
   - Install Android SDK Platform Tools
   - Add ADB to your system PATH
   - Verify with: `adb version`

4. **Connect your Android device:**
   - Enable Developer Options and USB Debugging
   - Connect via USB and authorize the computer

5. **Run the application:**
   ```bash
   # Development mode (with DevTools)
   npm run dev

   # Production mode
   npm start
   ```

### Docker Usage

1. **Build and run with Docker Compose:**
   ```bash
   docker-compose up -d
   ```

2. **Access the application:**
   - **VNC Client:** Connect to `localhost:5900` (no password)
   - **Web Browser:** Open `http://localhost:8080` for web-based VNC access

3. **Stop the containers:**
   ```bash
   docker-compose down
   ```

### Manual Docker Build

```bash
# Build the image
docker build -t logcat-viewer .

# Run the container
docker run -it --rm \
  -p 5900:5900 \
  -v /dev/bus/usb:/dev/bus/usb \
  --privileged \
  logcat-viewer
```

## Usage

### Basic Operations

1. **Start Logcat:** Click "Start Logcat" or use `Cmd/Ctrl+R`
2. **Stop Logcat:** Click "Stop Logcat" or use `Cmd/Ctrl+S`
3. **Clear Logs:** Click "Clear" or use `Cmd/Ctrl+K`
4. **Export Logs:** Click "Export" or use `Cmd/Ctrl+E`

### Filtering

- **Text Filter:** Type in the filter input to search log messages and tags
- **Log Level Filter:** Select a specific log level from the dropdown
- **Real-time Filtering:** Filters are applied in real-time as you type

### Keyboard Shortcuts

- `Cmd/Ctrl+R` - Start logcat
- `Cmd/Ctrl+S` - Stop logcat
- `Cmd/Ctrl+K` - Clear logs
- `Cmd/Ctrl+E` - Export logs
- `Cmd/Ctrl+Q` - Quit application
- `Alt+Cmd+I` / `Ctrl+Shift+I` - Toggle Developer Tools

## Log Format

The application parses standard Android logcat format:
```
MM-DD HH:MM:SS.mmm  PID  TID LEVEL TAG: MESSAGE
```

### Log Levels
- **V** - Verbose (gray)
- **D** - Debug (blue)
- **I** - Info (green)
- **W** - Warning (yellow, highlighted background)
- **E** - Error (red, highlighted background)
- **F** - Fatal (bright red, highlighted background, bold)

## Project Structure

```
logcat-viewer/
├── src/
│   ├── main.js              # Electron main process
│   ├── preload.js           # Secure IPC bridge
│   └── renderer/
│       ├── index.html       # Main UI
│       ├── styles.css       # Application styles
│       └── renderer.js      # UI logic and logcat handling
├── package.json             # Dependencies and scripts
├── Dockerfile              # Container configuration
├── docker-compose.yml      # Multi-container setup
└── README.md               # This file
```

## Development

### Building for Distribution

```bash
# Install electron-builder globally (if not already installed)
npm install -g electron-builder

# Build for current platform
npm run build
```

### Adding Features

The application is structured for easy extension:

- **Main Process** (`src/main.js`) - Handles ADB process management and menu
- **Renderer Process** (`src/renderer/renderer.js`) - UI logic and log processing
- **Preload Script** (`src/preload.js`) - Secure communication bridge
- **Styles** (`src/renderer/styles.css`) - UI theming and layout

## Troubleshooting

### ADB Issues
- **"ADB Not Found"** - Install Android SDK Platform Tools and add to PATH
- **"No devices found"** - Check USB connection and enable USB debugging
- **Permission denied** - On Linux, you may need to add udev rules for your device

### Docker Issues
- **No USB devices** - Ensure Docker has access to USB devices (`--privileged` flag)
- **VNC connection fails** - Check that port 5900 is not in use by another application
- **App doesn't start** - Check container logs: `docker-compose logs logcat-viewer`

### Performance
- The application limits stored logs to 10,000 lines to prevent memory issues
- Only the last 1,000 filtered logs are rendered for performance
- Auto-scroll can be disabled by manually scrolling up in the log view

## Contributing

This is a lightweight foundation that can be extended with additional features:

- Device selection for multiple connected devices
- Log file import/export in different formats
- Custom log parsing rules
- Themes and customization options
- Plugin system for extended functionality

## License

MIT License - Feel free to modify and distribute as needed.
