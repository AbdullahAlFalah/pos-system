// Unified Barcode Scanner Utility
// 1) This utility handles barcode input from USB/Bluetooth barcode scanners:
// Scanners typically act as keyboard devices and send characters followed by Enter
// 2) Camera-based scanning (phone camera / webcam)
// Includes duplicate-scan protection & performance optimizations

import { BrowserMultiFormatReader, BarcodeFormat } from '@zxing/browser';
import { DecodeHintType } from '@zxing/library';

// ZXing Hints Configuration
const hints = new Map();
hints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.CODE_128,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  // add QR_CODE if needed
]);

class BarcodeScanner {
  constructor() {
    /* ===============================
     * KEYBOARD SCANNER STATE
     * =============================== */
    this.buffer = '';
    this.timeout = null;
    this.isKeyboardEnabled = false;
    this.timeoutDuration = 100; // ms - time to wait for complete barcode

    /* ===============================
     * CAMERA SCANNER STATE
     * =============================== */
    this.codeReader = null;
    this.videoElement = null;
    this.isCameraActive = false;

    /* ===============================
     * SOUND EFFECT
     * =============================== */
    this.scanSound = new Audio('/sounds/scan.mp3');
    this.scanSound.volume = 0.5;

    // Audio unlock helper — some browsers block audio until user interaction.
    this._audioUnlocked = false;
    this.unlockAudioOnce = () => {
      if (this._audioUnlocked) return;
      this.scanSound.play().then(() => {
        // Pause immediately; this "unlocks" future playback in many browsers.
        this.scanSound.pause();
        this.scanSound.currentTime = 0;
        this._audioUnlocked = true;
        console.log('Barcode scan sound unlocked by user interaction');
      }).catch(() => {
        console.debug('Attempt to unlock barcode scan sound failed (autoplay policy)');
      });
    };

    /* ===============================
     * SHARED STATE
     * =============================== */
    this.scanListeners = new Set();
    this.statusListeners = new Set();

    // Duplicate scan protection (Dedupe within short time window)
    this.lastScannedCode = null;
    this.lastScanTime = 0;
    this.duplicateThreshold = 1500; // ms (ignore same barcode within this window)
  }

  /* ===============================
   * LISTENER MANAGEMENT
   * =============================== */
  // Add the listener for scanned barcodes
  addListener(callback) {
    if (typeof callback === 'function') {
      this.scanListeners.add(callback);
    }
  }

  // Remove the listener
  removeListener(callback) {
    this.scanListeners.delete(callback);
  }

  /* ===============================
   * KEYBOARD SCANNER
   * =============================== */
  // Start listening for barcode scans
  enableKeyboard() {
    if (this.isKeyboardEnabled) return;
    this.isKeyboardEnabled = true;
    document.addEventListener('keydown', this.handleKeyPress);
    // Try to unlock audio on first user click (works around autoplay restrictions)
    document.addEventListener('click', this.unlockAudioOnce, { once: true });
    console.log('Keyboard barcode scanner enabled');
    this.notifyStatus();
  }

  // Stop listening for barcode scans
  disableKeyboard() {
    if (!this.isKeyboardEnabled) return;
    this.isKeyboardEnabled = false;
    document.removeEventListener('keydown', this.handleKeyPress);
    this.buffer = '';
    clearTimeout(this.timeout);
    console.log('Keyboard barcode scanner disabled');
    this.notifyStatus();
  }

  // Handle key press events
  handleKeyPress = (e) => {
    // Ignore if user is typing in an input field (unless it's a barcode input field)
    const target = e.target;
    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    const isBarcodeInput = target.dataset?.barcodeInput === 'true';
    
    if (isInput && !isBarcodeInput) {
      return;
    }

    // Prevent default for barcode input
    if (isBarcodeInput) {
      e.preventDefault();
    }

    const char = e.key;

    // Enter key signifies end of barcode
    if (char === 'Enter') {
      if (this.buffer.length > 0) {
        this.processBarcode(this.buffer, 'keyboard');
        this.buffer = '';
      }
      clearTimeout(this.timeout);
      return;
    }

    // Add character to buffer
    this.buffer += char;

    // Reset timeout
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => {
      if (this.buffer.length > 0) {
        this.processBarcode(this.buffer, 'keyboard');
        this.buffer = '';
      }
    }, this.timeoutDuration);
  };

  /* ===============================
   * CAMERA SCANNER
   * =============================== */
  async startCamera(videoElement) {
    if (this.isCameraActive) return;
    if (!videoElement) {
      throw new Error('Video element is required to start camera scanner');
    }

    this.videoElement = videoElement;

    // Create a BrowserMultiFormatReader with default hints
    // (passing a plain object caused a hints Map error in the library)
    this.codeReader = new BrowserMultiFormatReader(hints);

    const constraints = {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
    };

    try {
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      console.log('Detected video input devices:', devices);
      const deviceId = devices && devices.length ? devices[0].deviceId : undefined;
      if (!deviceId) {
        console.warn('No specific video device found, using default camera');
      }

      await this.codeReader.decodeFromConstraints(
        constraints,
        videoElement,
        (result, err) => {
          if (result) {
            this.processBarcode(result.getText(), 'camera');
          }
          // Many frames will produce NotFoundException which is normal — only log unexpected errors
          if (err && !/NotFound/i.test(err.name)) {
            console.error('Camera scan error:', err);
          }
        }
      );

      // Only mark camera active after decodeFromVideoDevice starts successfully
      this.isCameraActive = true;
      this.notifyStatus();
      console.log('Camera barcode scanner started (deviceId:', deviceId, ')');
    } catch (err) {
      if (err?.name === "NotFoundException") {
        // Ignore – happens when no barcode is in frame
        return;
      }
      // console.error('Camera scanner error:', err);
      if (err?.name === 'NotAllowedError') {
        console.error('Camera permission denied by user:', err);
      } else if (err?.name === 'NotFoundError') {
        console.error('No camera device found:', err);
      }
      this.isCameraActive = false;
      this.notifyStatus();
    }
  }

  stopCamera() {
    if (!this.isCameraActive) return;

    try {
      this.codeReader?.stopContinuousDecode?.();
    } catch {}
    
    // Stop decoding
    const stream = this.videoElement?.srcObject;
    if (stream instanceof MediaStream) {
      stream.getTracks().forEach(track => track.stop());
    }

    this.codeReader = null;
    this.videoElement = null;
    this.isCameraActive = false;
    console.log('Camera barcode scanner stopped');
    this.notifyStatus();
  }

  /* ===============================
   * SHARED BARCODE PROCESSING
   * =============================== */
  // Process the scanned barcode
  async processBarcode(rawBarcode, source = 'unknown') {
    const barcode = rawBarcode?.trim();
    if (!barcode) return;

    const now = Date.now();

    // Duplicate scan protection
    if (
      barcode === this.lastScannedCode &&
      now - this.lastScanTime < this.duplicateThreshold
    ) {
      return;
    }

    // 📷 Extra throttle for camera (ZXing frame spam)
    if (source === 'camera' && now - this.lastScanTime < 300) {
      return;
    }

    this.lastScannedCode = barcode;
    this.lastScanTime = now;
    console.log(`Barcode scanned (${source}):`, barcode);

    // 🔊 Immediate sound feedback (may be blocked by autoplay policies)
    this._playSound();

    // Yield to Browser before heavy listeners
    await Promise.resolve();

    // Notify all scanListeners
    this._emitBarcode(barcode, source);
  }

  /* ===============================
   * EMISSION HELPERS
   * =============================== */
  _emitBarcode(barcode, source) {
    this.scanListeners.forEach(callback => {
      try {
        callback(barcode, source);
      } catch (error) {
        console.error('Error in barcode listener:', error);
      }
    });
  }

  _playSound() {
    this.scanSound.currentTime = 0;
    this.scanSound.play().catch(err => {
      console.debug('Barcode scan sound blocked:', err);
    });
  }

  // Manual barcode entry
  manualEntry(barcode) {
    if (barcode && barcode.trim().length > 0) {
      this.processBarcode(barcode.trim());
    }
  }

  /* ===============================
   * STATUS HELPERS
   * =============================== */
  // Get current state
  isKeyboardActive() {
    return this.isKeyboardEnabled;
  }

  isCameraRunning() {
    return this.isCameraActive;
  }

  /* ===============================
   * STATUS SUBSCRIPTIONS
   * =============================== */
  notifyStatus() {
    const status = {
      keyboard: this.isKeyboardEnabled,
      camera: this.isCameraActive,
    };

    this.statusListeners.forEach(cb => {
      try {
        cb(status);
      } catch (err) {
        console.error('Error in status listener:', err);
      }
    });
  }

  subscribeStatus(callback) {
    if (typeof callback === 'function') {
      this.statusListeners.add(callback);

      // Emit current status immediately
      callback({
        keyboard: this.isKeyboardEnabled,
        camera: this.isCameraActive,
      });

      // Return unsubscribe
      return () => this.statusListeners.delete(callback);
    }
  }

}

// Create singleton instance
const barcodeScanner = new BarcodeScanner();

export default barcodeScanner;
