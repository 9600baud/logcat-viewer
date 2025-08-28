FROM node:18-bullseye

# Install system dependencies for Electron and GUI applications
RUN apt-get update && apt-get install -y \
    libnss3-dev \
    libatk-bridge2.0-dev \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    libgbm1 \
    libxss1 \
    libasound2 \
    libatspi2.0-0 \
    libgtk-3-0 \
    libgdk-pixbuf2.0-0 \
    android-tools-adb \
    xvfb \
    x11vnc \
    fluxbox \
    wget \
    && rm -rf /var/lib/apt/lists/*

# Create app directory
WORKDIR /app

# Copy package files and configuration
COPY package*.json ./
COPY webpack.config.js ./
COPY tsconfig.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY src/ ./src/

# Build the React app
RUN npm run build:renderer

# Create a script to run the app with virtual display
RUN echo '#!/bin/bash\n\
export DISPLAY=:99\n\
Xvfb :99 -screen 0 1024x768x24 > /dev/null 2>&1 &\n\
sleep 2\n\
fluxbox > /dev/null 2>&1 &\n\
x11vnc -display :99 -nopw -listen localhost -xkb -ncache 10 -ncache_cr -quiet -forever > /dev/null 2>&1 &\n\
npm run build:renderer && npx electron . --no-sandbox\n' > /app/start.sh && chmod +x /app/start.sh

# Expose VNC port for remote access
EXPOSE 5900

# Set environment variables
ENV DISPLAY=:99
ENV ELECTRON_DISABLE_SECURITY_WARNINGS=true

# Run the application
CMD ["/app/start.sh"]
